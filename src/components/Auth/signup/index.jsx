import AuthBrand from '../AuthBrand'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { isValidPhoneNumber } from 'react-phone-number-input'
import CommonForm from '../../../utils/Form/commonform'
import useApi from '../../../hooks/useApi'

const EMAIL_PATTERN = /\S+@\S+\.\S+/

function Signup({ onSignupSuccess }) {
  const { register: registerUser, loading } = useApi()

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm({
    mode: 'onTouched',
    defaultValues: { name: '', email: '', phone: '', password: '', companyCode: '' },
  })

  // Only these fields are ever sent — no companyId, no role, no status. The
  // backend looks up the company from companyCode and always forces
  // role: "Employee", status: "Active" itself; nothing here can change that.
  const onSubmit = async ({ name, email, phone, password, companyCode }) => {
    try {
      const data = await registerUser({ name, email, phone, password, companyCode })
      onSignupSuccess?.(data?.message, email, phone)
    } catch (err) {
      toast.error(err.message || 'Registration failed.')
    }
  }

  return (
    <div className="auth-page auth-page--dark">
      <div className="auth-card">
        <AuthBrand />
        <p className="eyebrow">HR Office</p>
        <h1>Create Your Account</h1>
        <p>Join your company&apos;s workspace.</p>

        <CommonForm
          formClassName="auth-form"
          fieldClassName="auth-field"
          register={register}
          control={control}
          errors={errors}
          fields={[
            {
              name: 'name',
              label: 'Full Name',
              type: 'text',
              placeholder: 'Your name',
              className: 'auth-input',
              rules: { required: 'Full name is required' },
            },
            {
              name: 'email',
              label: 'Email Address',
              type: 'email',
              placeholder: 'you@company.com',
              className: 'auth-input',
              rules: {
                required: 'Email is required',
                pattern: { value: EMAIL_PATTERN, message: 'Please enter a valid email address' },
              },
            },
            {
              name: 'phone',
              label: 'Phone Number',
              id: 'signup-phone',
              type: 'phone',
              rules: {
                validate: (value) => (value ? isValidPhoneNumber(value) || 'Please enter a valid phone number' : true),
              },
            },
            {
              name: 'password',
              label: 'Password',
              type: 'password',
              showToggle: true,
              placeholder: 'Create a password',
              className: 'auth-input',
              rules: {
                required: 'Password is required',
                minLength: { value: 6, message: 'Password must be at least 6 characters long.' },
              },
            },
            {
              name: 'companyCode',
              label: 'Company Code',
              type: 'text',
              placeholder: 'e.g. A1B2C3',
              className: 'auth-input',
              rules: { required: 'Company code is required' },
            },
          ]}
          onSubmit={handleSubmit(onSubmit)}
        >
          <p className="form-hint">Please enter the company code provided by your company Admin or HR.</p>

          <button type="submit" className="auth-submit-btn" disabled={loading} aria-busy={loading}>
            {loading ? <span className="app-loading-spinner app-button-spinner" aria-hidden="true" /> : null}
          {loading ? 'Submitting...' : 'Create Account'}
          </button>
        </CommonForm>

        <p className="auth-footer">
          Already have an account?{' '}
          <Link to="/">
            Login
          </Link>
        </p>
      </div>
    </div>
  )
}

export default Signup
