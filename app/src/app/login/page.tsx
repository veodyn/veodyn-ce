'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { LoginScreen } from '@/components/auth/login-screen'

function LoginWithReturnPath() {
  const params = useSearchParams()
  return <LoginScreen next={params.get('next')} />
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginScreen />}>
      <LoginWithReturnPath />
    </Suspense>
  )
}
