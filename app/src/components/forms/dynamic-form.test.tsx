import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders, resetStores } from '@/test/utils'
import { DynamicForm, jsonFieldError } from './dynamic-form'

afterEach(() => resetStores())

describe('DynamicForm', () => {
  it('associates a dynamically described field with its label', () => {
    renderWithProviders(
      <DynamicForm
        fields={[{ name: 'host', title: 'Host', type: 'text' }]}
        values={{}}
        onChange={() => {}}
      />
    )

    expect(screen.getByLabelText('Host')).toBeInTheDocument()
  })

  it('associates a select field with its label', async () => {
    const user = userEvent.setup()

    renderWithProviders(
      <DynamicForm
        fields={[
          {
            name: 'mode',
            title: 'Mode',
            type: 'select',
            options: [{ label: 'Basic', value: 'basic' }],
          },
        ]}
        values={{}}
        onChange={() => {}}
      />
    )

    await user.click(screen.getByLabelText('Mode'))
    expect(await screen.findByRole('option', { name: 'Basic' })).toBeInTheDocument()
  })

  it('renders the configured field types and options', async () => {
    const user = userEvent.setup()

    renderWithProviders(
      <DynamicForm
        fields={[
          { name: 'title', title: 'Title', type: 'text', required: true, placeholder: 'A title' },
          { name: 'enabled', title: 'Enabled', type: 'boolean' },
          {
            name: 'mode',
            title: 'Mode',
            type: 'select',
            options: [
              { label: 'Basic', value: 'basic' },
              { label: 'Advanced', value: 'advanced' },
            ],
          },
          { name: 'notes', title: 'Notes', type: 'textarea', placeholder: 'Add notes' },
          { name: 'limit', title: 'Limit', type: 'number' },
        ]}
        values={{ mode: 'basic', enabled: true, limit: 10 }}
        onChange={() => {}}
      />
    )

    expect(screen.getByPlaceholderText('A title')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Enabled' })).toBeChecked()

    const modeTrigger = screen.getByRole('combobox')
    expect(await within(modeTrigger).findByText('Basic')).toBeInTheDocument()
    await user.click(modeTrigger)
    expect(await screen.findByRole('option', { name: 'Advanced' })).toBeInTheDocument()

    expect(screen.getByPlaceholderText('Add notes')).toBeInTheDocument()
    expect(screen.getByRole('spinbutton')).toHaveValue(10)
  })

  it.each([
    ['false', false],
    ['0', false],
    ['no', false],
    ['', false],
    ['true', true],
    ['1', true],
  ])('reads a boolean stored as the string %j as %s', (stored, expected) => {
    renderWithProviders(
      <DynamicForm
        fields={[{ name: 'enabled', title: 'Enabled', type: 'boolean' }]}
        values={{ enabled: stored }}
        onChange={vi.fn()}
      />
    )

    const box = screen.getByRole('checkbox')
    expect(box).toHaveAttribute('aria-checked', String(expected))
  })

  it('passes valid edited values to onChange', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    function ControlledForm() {
      const [values, setValues] = useState<Record<string, unknown>>({ retained: 'yes', title: '' })
      return (
        <DynamicForm
          fields={[{ name: 'title', title: 'Title', type: 'text', placeholder: 'Title' }]}
          values={values}
          onChange={(next) => {
            onChange(next)
            setValues(next)
          }}
        />
      )
    }

    renderWithProviders(<ControlledForm />)
    await user.type(screen.getByPlaceholderText('Title'), 'Hello')

    expect(onChange).toHaveBeenLastCalledWith({ retained: 'yes', title: 'Hello' })
  })

  it("renders a field's description as help text under its label", () => {
    renderWithProviders(
      <DynamicForm
        fields={[
          {
            name: 'community',
            title: 'SNMP Community String',
            type: 'password',
            description: 'SNMP v1 and v2c send this in plain text on the wire.',
          },
        ]}
        values={{}}
        onChange={() => {}}
      />
    )

    expect(screen.getByText('SNMP v1 and v2c send this in plain text on the wire.')).toBeInTheDocument()
    const input = screen.getByLabelText('SNMP Community String')
    const descId = input.getAttribute('aria-describedby')
    expect(descId).toBeTruthy()
    expect(document.getElementById(String(descId))).toHaveTextContent(
      'SNMP v1 and v2c send this in plain text on the wire.'
    )
  })

  it('renders no description element when a field has none', () => {
    renderWithProviders(
      <DynamicForm
        fields={[{ name: 'host', title: 'Host', type: 'text' }]}
        values={{}}
        onChange={() => {}}
      />
    )

    expect(screen.getByLabelText('Host')).not.toHaveAttribute('aria-describedby')
  })

  describe('a json field', () => {
    it('renders as a textarea, not a single-line input', () => {
      renderWithProviders(
        <DynamicForm
          fields={[{ name: 'default_devices', title: 'Devices (JSON)', type: 'json' }]}
          values={{}}
          onChange={() => {}}
        />
      )

      expect(screen.getByLabelText('Devices (JSON)').tagName).toBe('TEXTAREA')
    })

    it('flags malformed JSON inline as the user types, and clears it once fixed', async () => {
      function ControlledForm() {
        const [values, setValues] = useState<Record<string, unknown>>({})
        return (
          <DynamicForm
            fields={[{ name: 'default_devices', title: 'Devices (JSON)', type: 'json' }]}
            values={values}
            onChange={setValues}
          />
        )
      }

      renderWithProviders(<ControlledForm />)
      const field = screen.getByLabelText('Devices (JSON)')

      fireEvent.change(field, { target: { value: '{not valid' } })
      expect(await screen.findByRole('alert')).toHaveTextContent(/not valid json/i)
      expect(field).toHaveAttribute('aria-invalid', 'true')

      fireEvent.change(field, { target: { value: '[{"name": "a", "host": "10.0.0.1"}]' } })
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it('does not flag an empty json field: that is a required-field concern, not a shape one', () => {
      renderWithProviders(
        <DynamicForm
          fields={[{ name: 'default_devices', title: 'Devices (JSON)', type: 'json', required: true }]}
          values={{}}
          onChange={() => {}}
        />
      )

      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
  })

  describe('jsonFieldError', () => {
    it('accepts valid JSON and rejects malformed JSON', () => {
      expect(jsonFieldError('[]')).toBeNull()
      expect(jsonFieldError('')).toBeNull()
      expect(jsonFieldError('{"a": 1}')).toBeNull()
      expect(jsonFieldError('{not valid')).not.toBeNull()
    })

    it('rejects a default_devices value that parses but is not a non-empty list of objects', () => {
      expect(jsonFieldError('{}', 'default_devices')).not.toBeNull()
      expect(jsonFieldError('null', 'default_devices')).not.toBeNull()
      expect(jsonFieldError('[]', 'default_devices')).not.toBeNull()
      expect(jsonFieldError('"a string"', 'default_devices')).not.toBeNull()
      expect(jsonFieldError('42', 'default_devices')).not.toBeNull()
      expect(jsonFieldError('[1, 2, 3]', 'default_devices')).not.toBeNull()
    })

    it('accepts a valid default_devices list', () => {
      expect(
        jsonFieldError('[{"name": "I-5 NB MP12", "host": "10.0.1.20"}]', 'default_devices')
      ).toBeNull()
    })

    it('does not apply the default_devices shape check to other json fields', () => {
      expect(jsonFieldError('{"1": "Line 1"}', 'route_labels')).toBeNull()
    })
  })
})
