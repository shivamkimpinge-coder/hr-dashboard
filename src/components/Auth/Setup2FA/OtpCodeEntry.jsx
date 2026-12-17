import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import useApi from '../../../hooks/useApi'

const CODE_LENGTH = 6
const RESEND_COOLDOWN_SECONDS = 120
const remainingSeconds = (deadline) => Math.max(0, Math.ceil((deadline - performance.now()) / 1000))
const formatCountdown = (seconds) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
const expiryDeadlineFrom = (info) => {
  const expiresAt = Date.parse(info?.expiresAt)
  const serverTime = Date.parse(info?.serverTime)
  // Use the server's own times, then count elapsed time locally. A browser
  // clock in another timezone or set incorrectly cannot alter OTP validity.
  return Number.isFinite(expiresAt) && Number.isFinite(serverTime)
    ? performance.now() + Math.max(0, expiresAt - serverTime)
    : null
}

// The 6-digit entry grid + resend/verify logic, shared by Setup2FA (post
// signup) and Login (every-login OTP gate) — both send a code to a known
// destination and need identical digit-box behavior (paste, native OTP
// autofill, backspace-to-previous), differing only in what happens after a
// successful verify, which the caller controls via onVerified.
function OtpCodeEntry({
  destination,
  channel,
  onVerified,
  onChangeMethod,
  changeMethodLabel = 'Change method',
  verifiedToast,
  // Passed by both callers now: Setup2FA's signup flow binds the code to the
  // not-yet-authenticated account it's verifying for (see authControllers.js
  // completeSignupVerification), and Login's per-login OTP step binds it to
  // the account being signed into, so two accounts that happen to share a
  // destination (e.g. the same phone number) can't satisfy each other's gate.
  accountEmail,
  expiryInfo,
}) {
  const { sendOtp, verifyOtp } = useApi()
  const [digits, setDigits] = useState(Array(CODE_LENGTH).fill(''))
  const [verifying, setVerifying] = useState(false)
  const [resending, setResending] = useState(false)
  const [error, setError] = useState('')
  const [resendDeadline, setResendDeadline] = useState(() => expiryDeadlineFrom(expiryInfo) ?? performance.now() + RESEND_COOLDOWN_SECONDS * 1000)
  const [cooldown, setCooldown] = useState(() => remainingSeconds(expiryDeadlineFrom(expiryInfo) ?? performance.now() + RESEND_COOLDOWN_SECONDS * 1000))
  const [expiryDeadline, setExpiryDeadline] = useState(() => expiryDeadlineFrom(expiryInfo))
  const [expiresIn, setExpiresIn] = useState(() => {
    const deadline = expiryDeadlineFrom(expiryInfo)
    return deadline === null ? null : remainingSeconds(deadline)
  })
  const isExpired = expiresIn === 0
  const inputRefs = useRef([])

  useEffect(() => {
    inputRefs.current[0]?.focus()
  }, [])

  useEffect(() => {
    const tick = () => {
      setCooldown(remainingSeconds(resendDeadline))
      if (expiryDeadline !== null) setExpiresIn(remainingSeconds(expiryDeadline))
    }
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [resendDeadline, expiryDeadline])

  const code = digits.join('')
  const isComplete = code.length === CODE_LENGTH

  const setDigitAt = (index, value) => {
    setDigits((prev) => {
      const next = [...prev]
      next[index] = value
      return next
    })
  }

  // Shared by paste and native OTP autofill — both hand over the whole
  // code at once (a clipboard string, or the browser inserting it into a
  // single input via autoComplete="one-time-code"), so both fill every box
  // from the start rather than just the one that received the event.
  const fillFromStart = (raw) => {
    const chars = raw.replace(/\D/g, '').slice(0, CODE_LENGTH)
    if (!chars) return false
    setDigits((prev) => {
      const next = [...prev]
      chars.split('').forEach((char, i) => {
        next[i] = char
      })
      return next
    })
    inputRefs.current[Math.min(chars.length, CODE_LENGTH - 1)]?.focus()
    return true
  }

  const handleChange = (index, rawValue) => {
    const digitsOnly = rawValue.replace(/\D/g, '')
    setError('')
    // iOS/Android autofill (triggered by autoComplete="one-time-code")
    // inserts the full code into whichever box is focused via a normal
    // input event, not a paste event — without this, only the last digit
    // of that string would survive the single-char slice below.
    if (digitsOnly.length > 1) {
      fillFromStart(digitsOnly)
      return
    }
    setDigitAt(index, digitsOnly)
    if (digitsOnly && index < CODE_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  const handleKeyDown = (index, event) => {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  const handlePaste = (event) => {
    const pasted = event.clipboardData.getData('text')
    if (!fillFromStart(pasted)) return
    event.preventDefault()
  }

  const handleVerify = async (event) => {
    event.preventDefault()
    if (!isComplete || verifying || isExpired) return

    setVerifying(true)
    setError('')
    try {
      await verifyOtp({ channel, destination, code, accountEmail })
      if (verifiedToast) toast.success(verifiedToast)
      await onVerified?.()
    } catch (err) {
      setError(err.message || 'Verification failed.')
      if (expiryDeadline !== null && /expired or not found/i.test(err.message || '')) setExpiresIn(0)
      setDigits(Array(CODE_LENGTH).fill(''))
      inputRefs.current[0]?.focus()
    } finally {
      setVerifying(false)
    }
  }

  const handleResend = async () => {
    if (cooldown > 0 || resending) return
    setResending(true)
    setError('')
    try {
      const sent = await sendOtp({ channel, destination, accountEmail })
      setDigits(Array(CODE_LENGTH).fill(''))
      const deadline = expiryDeadlineFrom(sent)
      setExpiryDeadline(deadline)
      setExpiresIn(deadline === null ? null : remainingSeconds(deadline))
      setResendDeadline(deadline ?? performance.now() + RESEND_COOLDOWN_SECONDS * 1000)
      setCooldown(deadline === null ? RESEND_COOLDOWN_SECONDS : remainingSeconds(deadline))
      inputRefs.current[0]?.focus()
      toast.success(`Verification code resent to ${destination}.`)
    } catch (err) {
      toast.error(err.message || 'Failed to resend code.')
    } finally {
      setResending(false)
    }
  }

  return (
    <>
      <p className="form-hint">
        We sent a 6-digit code to <strong>{destination}</strong>.
        {onChangeMethod ? (
          <>
            {' '}
            <button type="button" className="auth-text-btn auth-resend-btn" onClick={onChangeMethod}>
              {changeMethodLabel}
            </button>
          </>
        ) : null}
      </p>

      {expiresIn !== null ? (
        isExpired ? <p className="field-error" role="status">This code has expired. Request a new code.</p>
          : <p className="form-hint">Code expires in {formatCountdown(expiresIn)}.</p>
      ) : null}

      <form className="auth-form" onSubmit={handleVerify}>
        <div className="auth-otp-row" onPaste={handlePaste}>
          {digits.map((digit, index) => (
            <input
              // eslint-disable-next-line react/no-array-index-key
              key={index}
              ref={(el) => {
                inputRefs.current[index] = el
              }}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={1}
              className="auth-otp-input"
              value={digit}
              onChange={(event) => handleChange(index, event.target.value)}
              onKeyDown={(event) => handleKeyDown(index, event)}
              aria-label={`Digit ${index + 1} of verification code`}
            />
          ))}
        </div>

        {error ? <p className="field-error">{error}</p> : null}

        <p className="form-hint">
          Didn&apos;t get a code?{' '}
          <button type="button" className="auth-text-btn auth-resend-btn" onClick={handleResend} disabled={cooldown > 0 || resending}>
            {cooldown > 0 ? `Resend in ${formatCountdown(cooldown)}` : resending ? 'Resending...' : 'Resend code'}
          </button>
        </p>

        <button type="submit" className="auth-submit-btn" disabled={!isComplete || verifying || isExpired} aria-busy={verifying}>
          {verifying ? <span className="app-loading-spinner app-button-spinner" aria-hidden="true" /> : null}
          {verifying ? 'Verifying...' : 'Verify & Continue'}
        </button>
      </form>
    </>
  )
}

export default OtpCodeEntry
