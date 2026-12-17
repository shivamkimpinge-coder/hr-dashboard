import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import Button from '../../../utils/Button/button'
import SectionTabs from '../../../utils/SectionTabs/sectionTabs'
import CommonForm from '../../../utils/Form/commonform'

import useApi from '../../../hooks/useApi'
import { LoadingState } from '../../../utils/Loading/LoadingState'
import EmployeeSearchFilter from '../../../utils/EmployeeSearchFilter'

import {
  MONTHS,
  emptyGenerateForm,
  getSalaryComponentFields,
  computeNetSalary,
  formatCurrency,
} from '../payrollFormConfig'

function GenerateSalary() {
  const navigate = useNavigate()
  const { getSalaryStructure, generateSalary } = useApi()

  const [employeeError, setEmployeeError] = useState(false)
  const [structureMissing, setStructureMissing] = useState(false)
  const [loadingStructure, setLoadingStructure] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({ mode: 'onTouched', defaultValues: emptyGenerateForm })

  const employeeId = watch('employeeId')

  useEffect(() => {
    for (const field of ['basicSalary', 'hra', 'allowance', 'bonus', 'pf', 'tax', 'deduction']) {
      setValue(field, '')
    }
    if (!employeeId) {
      setStructureMissing(false)
      setLoadingStructure(false)
      return
    }

    let cancelled = false
    setStructureMissing(false)
    setLoadingStructure(true)

    getSalaryStructure(employeeId)
      .then((data) => {
        if (cancelled) return
        const s = data.salaryStructure
        setValue('basicSalary', s.basicSalary)
        setValue('hra', s.hra)
        setValue('allowance', s.allowance)
        setValue('bonus', s.bonus)
        setValue('pf', s.pf)
        setValue('tax', s.tax)
        setValue('deduction', s.deduction)
      })
      .catch((error) => {
        if (!cancelled && error.status === 404) {
          setStructureMissing(true)
        } else if (!cancelled) {
          toast.error(error.message)
        }
      })
      .finally(() => { if (!cancelled) setLoadingStructure(false) })

    return () => {
      cancelled = true
    }
  }, [employeeId, getSalaryStructure, setValue])

  const values = watch()
  const previewNet = useMemo(() => computeNetSalary(values), [values])

  const onSubmit = async (formData) => {
    if (!formData.employeeId) { setEmployeeError(true); return }
    if (loadingStructure) return
    try {
      const { payroll } = await generateSalary(formData)
      toast.success('Salary generated successfully.')
      reset(emptyGenerateForm)
      navigate('/dashboard/payroll', { state: { payroll } })
    } catch (error) {
      toast.error(error.message)
    }
  }

  const periodFields = [
    {
      name: 'month',
      label: 'Month',
      id: 'gen-month',
      type: 'select',
      options: MONTHS.map((month) => ({ value: month, label: month })),
    },
    {
      name: 'year',
      label: 'Year',
      id: 'gen-year',
      type: 'number',
      min: '2000',
      max: '2100',
      rules: { required: 'Year is required', valueAsNumber: true },
    },
  ]

  return (
    <div className="panel detail-panel">
      <SectionTabs
        tabs={[
          { label: 'My Payslips', to: '/dashboard/payroll', end: true },
          { label: 'Salary Structure', to: '/dashboard/payroll/structure' },
          { label: 'Generate Salary', to: '/dashboard/payroll/generate' },
        ]}
      />

      <div className="panel-heading">
        <div>
          <p className="eyebrow">Payroll</p>
          <h3>Generate Salary</h3>
        </div>
      </div>

      {structureMissing ? (
        <div className="feedback-banner">
          No saved salary structure for this employee — fill in the amounts below to generate a one-off payslip.
        </div>
      ) : null}
      {loadingStructure ? <LoadingState variant="inline" label="Loading salary structure" /> : null}

      <EmployeeSearchFilter id="gen-employeeId" label="Employee" allowAll={false} value={employeeId} onChange={(value) => { setValue('employeeId', value, { shouldValidate: true }); setEmployeeError(false) }} />
      {employeeError ? <p className="field-error" role="alert">Please select an employee.</p> : null}

      <CommonForm
        formClassName="employee-form"
        layoutClassName="form-grid"
        fields={[...periodFields, ...getSalaryComponentFields({ idPrefix: 'gen-' })]}
        register={register}
        errors={errors}
        onSubmit={handleSubmit(onSubmit)}
      >
        <p className="form-hint">
          Loss of Pay for that employee's Approved leave in the selected month is added automatically when you
          generate — it isn't part of this preview.
        </p>
        <div className="payroll-net-preview">
          <span>Net Salary (before LOP)</span>
          <strong>{formatCurrency(previewNet)}</strong>
        </div>
        <div className="action-row">
          <Button type="submit" loading={isSubmitting} disabled={loadingStructure}>
            {isSubmitting ? 'Generating...' : 'Generate Salary'}
          </Button>
        </div>
      </CommonForm>
    </div>
  )
}

export default GenerateSalary
