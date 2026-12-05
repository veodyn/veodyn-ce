import mock
from click.testing import CliRunner

from redash.cli import manager
from tests import BaseTestCase


class ShellCommandTests(BaseTestCase):
    def test_shell_embeds_a_repl_with_the_application_shell_context(self):
        with mock.patch("ptpython.repl.embed") as embed:
            result = CliRunner().invoke(manager, ["shell"])

        self.assertIsNone(result.exception, result.output)
        embed.assert_called_once()
        self.assertIs(self.app, embed.call_args.kwargs["globals"]["app"])
