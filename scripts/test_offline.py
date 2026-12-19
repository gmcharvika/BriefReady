"""Run the repository tests without dotenv, inherited AI credentials or external sockets."""
import os
import sys


def offline_guard(event, args):
    if event == "open" and isinstance(args[0], (str, bytes)):
        if os.path.basename(os.fsdecode(args[0])).lower() == ".env":
            raise PermissionError("Tests cannot access .env")
    if event in {"socket.connect", "socket.sendto", "socket.getaddrinfo", "socket.gethostbyname"}:
        address = args[0] if event.startswith("socket.get") else args[-1]
        if isinstance(address, tuple):
            address = address[0]
        # Windows asyncio uses loopback socket pairs.
        if address not in ("127.0.0.1", "::1"):
            raise PermissionError("External network disabled during tests")


if __name__ == "__main__":
    for key in list(os.environ):
        if key.upper().startswith(("GOOGLE_", "GEMINI_", "VERTEX_", "CLOUDSDK_", "PYTEST_")):
            del os.environ[key]
    os.environ.update(PYTHON_DOTENV_DISABLED="1", PYTEST_DISABLE_PLUGIN_AUTOLOAD="1")
    sys.addaudithook(offline_guard)
    import pytest

    sys.exit(pytest.main(["-p", "no:cacheprovider", "-o", "addopts=", "--tb=short"]))
