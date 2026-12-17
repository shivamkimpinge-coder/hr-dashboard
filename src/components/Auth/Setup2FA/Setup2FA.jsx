import AuthBrand from '../AuthBrand'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { IconMail, IconPhone } from '../../Layout/Sidebar/icons'
import useApi from '../../../hooks/useApi'
import OtpCodeEntry from './OtpCodeEntry'

// Never show the full address/number on a selector a shoulder-surfer
// could read — enough characters to confirm "yes, that's mine" only.
const maskEmail = (value) => {
  const [user, domain] = value.split('@')
  if (!domain) return value
  const visible = user.slice(0, Math.min(2, user.length))
  return `${visible}${'*'.repeat(Math.max(user.length - visible.length, 1))}@${domain}`
}

const maskPhone = (value) => {
  const digits = value.replace(/\D/g, '')
  if (digits.length < 4) return value
  return `•••• ${digits.slice(-4)}`
}

function Setup2FA() {
  const location = useLocation()
  const navigate = useNavigate()
  const { sendOtp, completeSignupVerification } = useApi()
  const email = location.state?.email || ''
  // Already collected on the signup form — same idea as email: a known
  // value to pick from, never something typed in again here.
  const phone = location.state?.phone || ''
  const pendingMessage = location.state?.message || ''

  // 'select' = choose which already-known destination to use. 'otp' = a
  // dedicated screen with only the code entry, once a code has actually
  // been sent. The two never show together.
  const [step, setStep] = useState('select')
  const [method, setMethod] = useState(email ? 'email' : 'phone')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [otpExpiry, setOtpExpiry] = useState(null)

  // location.state only exists right after the signup→navigate handoff —
  // a refresh or a direct visit to this URL loses it, leaving both method
  // cards permanently disabled with no way forward. The account is already
  // Active by this point either way, so there's nothing to actually get
  // stuck on: send them to sign in, where the normal per-login OTP gate
  // picks up (defaulting to email) instead of leaving a dead-end screen.
  useEffect(() => {
    if (!email) {
      toast.error('Please sign in to continue — we’ll send a fresh code if needed.')
      navigate('/', { replace: true })
    }
  }, [email, navigate])

  const destination = method === 'email' ? email : phone
  const canSend = Boolean(destination)

  const selectMethod = (nextMethod) => {
    setMethod(nextMethod)
    setError('')
  }

  const handleSendCode = async (event) => {
    event.preventDefault()
    if (!canSend || sending) return

    setSending(true)
    setError('')
    try {
      const sent = await sendOtp({ channel: method, destination, accountEmail: email })
      setOtpExpiry(sent)
      setStep('otp')
      toast.success(`Verification code sent to ${destination}.`)
    } catch (err) {
      setError(err.message || 'Failed to send verification code.')
    } finally {
      setSending(false)
    }
  }

  const handleChangeMethod = () => {
    setStep('select')
    setError('')
  }

  const handleVerified = async () => {
    try {
      // Saves which channel/number was just proven, so every login's OTP
      // gate (authControllers.js login()) sends there instead of always
      // defaulting to email. Non-fatal if it fails — the account is still
      // verified either way, it would just fall back to email at login.
      await completeSignupVerification({ email, channel: method, destination })
    } catch (err) {
      console.error('Failed to save preferred verification channel:', err)
    }
    navigate('/', { replace: true, state: { signupSuccess: true, message: pendingMessage } })
  }

  return (
    <div className="auth-page auth-page--dark">
      <div className="auth-card">
        <AuthBrand />
        <p className="eyebrow">HR Office</p>

        {step === 'select' ? (
          <>
            <h1>Verify Your Account</h1>
            <p>Choose how you&apos;d like to receive your 6-digit verification code.</p>

            <div className="auth-method-cards" role="radiogroup" aria-label="Verification method">
              <button
                type="button"
                role="radio"
                aria-checked={method === 'email'}
                className={`auth-method-card${method === 'email' ? ' is-active' : ''}`}
                onClick={() => selectMethod('email')}
                disabled={!email}
              >
                <span className="auth-method-card-icon">
                  <IconMail />
                </span>
                <span className="auth-method-card-body">
                  <strong>Email</strong>
                  <span>{email ? maskEmail(email) : 'No email on file'}</span>
                </span>
                <span className="auth-method-card-check" aria-hidden="true" />
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={method === 'phone'}
                className={`auth-method-card${method === 'phone' ? ' is-active' : ''}`}
                onClick={() => selectMethod('phone')}
                disabled={!phone}
              >
                <span className="auth-method-card-icon">
                  <IconPhone />
                </span>
                <span className="auth-method-card-body">
                  <strong>Phone (SMS)</strong>
                  <span>{phone ? maskPhone(phone) : 'No phone on file'}</span>
                </span>
                <span className="auth-method-card-check" aria-hidden="true" />
              </button>
            </div>

            <form className="auth-form" onSubmit={handleSendCode}>
              {error ? <p className="field-error">{error}</p> : null}

              <button type="submit" className="auth-submit-btn" disabled={!canSend || sending} aria-busy={sending}>
                {sending ? <span className="app-loading-spinner app-button-spinner" aria-hidden="true" /> : null}
          {sending ? 'Sending...' : 'Send Code'}
              </button>
            </form>
          </>
        ) : (
          <>
            <h1>Enter Verification Code</h1>
            <OtpCodeEntry
              destination={destination}
              channel={method}
              onChangeMethod={handleChangeMethod}
              onVerified={handleVerified}
              verifiedToast={method === 'phone' ? 'Phone verified.' : 'Email verified.'}
              accountEmail={email}
              expiryInfo={otpExpiry}
            />
          </>
        )}

        <p className="auth-footer">
          <Link to="/signup">Back to Sign Up</Link>
        </p>
      </div>
    </div>
  )
}

export default Setup2FA
