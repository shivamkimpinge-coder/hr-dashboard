import AuthBrand from '../AuthBrand'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation } from 'react-router-dom'
import toast from 'react-hot-toast'
import useApi, {
  clearSession,
  setToken,
  takeSessionEndedMessage,
} from '../../../hooks/useApi'

import CommonForm from '../../../utils/Form/commonform'
import OtpCodeEntry from '../Setup2FA/OtpCodeEntry'

const EMAIL_PATTERN = /\S+@\S+\.\S+/

function Login({ onLoginSuccess, onForgotPassword }) {
  const location = useLocation()
  const { login, getCurrentUser, sendOtp, loading } = useApi()

  // Every single login requires an OTP, sent to whichever channel the
  // account verified at signup (backend: authControllers.js login() always
  // returns {requiresOtp:true, channel, destination} instead of a token
  // until a fresh one is verified — channel/destination come from the
  // account's own preferredOtpChannel, not a hardcoded guess). The password
  // form is swapped for the OTP entry rather than navigating away, so the
  // already-verified password never has to leave this component (no router
  // state, no URL) — completing it just re-submits the same login() call,
  // which this time finds the fresh verified code and returns a real token.
  const [otpStep, setOtpStep] = useState(false)
  const [pendingCredentials, setPendingCredentials] = useState(null)
  const [otpChannel, setOtpChannel] = useState('email')
  const [otpDestination, setOtpDestination] = useState('')
  const [otpExpiry, setOtpExpiry] = useState(null)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    mode: 'onTouched',
    defaultValues: { email: '', password: '' },
  })

  useEffect(() => {
    if (location.state?.signupSuccess) {
      toast.success(
        location.state.message || 'Account created successfully. You can now sign in.',
        { id: 'signup-success', duration: 6000 }
      )
    }
  }, [location.state])

  useEffect(() => {
    const endedMessage = takeSessionEndedMessage()
    if (endedMessage) {
      toast.error(endedMessage, { id: 'session-ended', duration: 6000 })
    }
  }, [])

  // Shared by the normal path and the post-OTP retry — both end with the
  // same token, same /auth/me read, same onLoginSuccess handoff.
  const completeSession = async (data) => {
    setToken(data.token)
    let me
    try {
      me = await getCurrentUser()
    } catch (err) {
      clearSession()
      throw err
    }

    toast.success('Welcome back!')
    onLoginSuccess?.(me.user, data.token)
  }

  const onSubmit = async ({ email, password }) => {
    try {
      
      const data = await login({ email, password })

      if (data.requiresOtp) {
        try {
          const sent = await sendOtp({ channel: data.channel, destination: data.destination, accountEmail: email })
          setPendingCredentials({ email, password })
          setOtpChannel(data.channel)
          setOtpDestination(data.destination)
          setOtpExpiry(sent)
          setOtpStep(true)
        } catch (err) {
          toast.error(err.message || 'Failed to send verification code.')
        }
        return
      }

      await completeSession(data)
    } catch (err) {
      // A pending or deactivated account is a longer explanation than a simple
      // credential error, so it gets more time on screen.
      const isStatusBlock = err.status === 403
      toast.error(err.message || 'Invalid email or password.', {
        duration: isStatusBlock ? 6000 : 4000,
      })
    }
  }

  const handleOtpVerified = async () => {
    try {
      const data = await login(pendingCredentials)
      if (data.requiresOtp) {
        // Shouldn't happen right after a successful verify, but the two-minute
        // window could in principle have just elapsed — fail safely rather
        // than looping.
        toast.error('Verification expired. Please sign in again.')
        setOtpStep(false)
        return
      }
      await completeSession(data)
    } catch (err) {
      toast.error(err.message || 'Login failed. Please try again.')
    }
  }

  const handleBackToSignIn = () => {
    setOtpStep(false)
    setPendingCredentials(null)
  }

  return (
    <div className="auth-page auth-page--dark">
      <div className="auth-card">
        <AuthBrand />
        {otpStep ? (
          <>
            <h1>Verify It&apos;s You</h1>
            <p>Signing in needs a quick check every time.</p>
            <OtpCodeEntry
              destination={otpDestination}
              channel={otpChannel}
              accountEmail={pendingCredentials?.email}
              expiryInfo={otpExpiry}
              onChangeMethod={handleBackToSignIn}
              changeMethodLabel="Back to Sign In"
              onVerified={handleOtpVerified}
              verifiedToast="Verified."
            />
          </>
        ) : (
          <>
            <h1>Welcome back</h1>
            <p>Sign in to your HR Office workspace.</p>

            <CommonForm
              formClassName="auth-form"
              fieldClassName="auth-field"
              register={register}
              errors={errors}
              fields={[
                {
                  name: 'email',
                  label: 'Email',
                  type: 'email',
                  autoComplete: 'username',
                  placeholder: 'Enter your email',
                  className: 'auth-input',
                  rules: {
                    required: 'Email is required',
                    pattern: { value: EMAIL_PATTERN, message: 'Please enter a valid email address' },
                  },
                },
                {
                  name: 'password',
                  label: 'Password',
                  type: 'password',
                  autoComplete: 'current-password',
                  showToggle: true,
                  placeholder: 'Enter your password',
                  className: 'auth-input',
                  rules: { required: 'Password is required' },
                },
              ]}
              onSubmit={handleSubmit(onSubmit)}
            >
              <div className="auth-options">


                <button type="button" className="auth-text-btn" onClick={onForgotPassword}>
                  Forgot Password?
                </button>
              </div>

              <button type="submit" className="auth-submit-btn" disabled={loading} aria-busy={loading}>
                {loading ? <span className="app-loading-spinner app-button-spinner" aria-hidden="true" /> : null}
          {loading ? 'Signing In...' : 'Sign In'}
              </button>
            </CommonForm>
          </>
        )}

        <div className="auth-footer">
          Don&apos;t have an account? <Link to="/signup">Create Account</Link>
        </div>
      </div>
    </div>
  )
}

export default Login
