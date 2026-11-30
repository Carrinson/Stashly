import os

from sendbyte import SendByte, SendByteError

SENDBYTE_API_KEY = os.environ.get("SENDBYTE_API_KEY")
EMAIL_FROM = os.environ.get("EMAIL_FROM", "Stashly <noreply@sendbyte.africa>")
APP_BASE_URL = os.environ.get("APP_BASE_URL", "http://localhost:8000").rstrip("/")
EMAIL_ENABLED = bool(SENDBYTE_API_KEY)

_client = SendByte(SENDBYTE_API_KEY) if EMAIL_ENABLED else None


def send_email(to: str, subject: str, html: str) -> bool:
    """Send an email via SendByte. Returns True on success.

    When no API key is configured (local dev), the message is logged to the
    console instead of sent, so the verification / reset flows are still testable.
    """
    if not EMAIL_ENABLED:
        print(f"\n[email disabled — dev fallback]\nTo: {to}\nSubject: {subject}\n{html}\n")
        return True
    try:
        _client.emails.send(from_=EMAIL_FROM, to=to, subject=subject, html=html)
        return True
    except SendByteError as exc:
        print(f"[email error] failed to send to {to}: {exc}")
        return False


def _button(url: str, label: str) -> str:
    return (
        f'<p><a href="{url}" '
        'style="display:inline-block;padding:10px 18px;background:#4f7cff;'
        'color:#fff;text-decoration:none;border-radius:6px">'
        f"{label}</a></p>"
        f'<p style="color:#666;font-size:13px">Or paste this link into your browser:<br>{url}</p>'
    )


def send_verification_email(to: str, token: str) -> bool:
    url = f"{APP_BASE_URL}/verify?token={token}"
    html = (
        "<h2>Verify your email</h2>"
        "<p>Welcome to Stashly! Confirm your email address to finish setting up your account.</p>"
        + _button(url, "Verify email")
        + "<p style='color:#666;font-size:13px'>This link expires in 24 hours.</p>"
    )
    return send_email(to, "Verify your Stashly email", html)


def send_password_reset_email(to: str, token: str) -> bool:
    url = f"{APP_BASE_URL}/reset?token={token}"
    html = (
        "<h2>Reset your password</h2>"
        "<p>We received a request to reset your Stashly password. "
        "If that wasn't you, you can safely ignore this email.</p>"
        + _button(url, "Reset password")
        + "<p style='color:#666;font-size:13px'>This link expires in 1 hour.</p>"
    )
    return send_email(to, "Reset your Stashly password", html)
