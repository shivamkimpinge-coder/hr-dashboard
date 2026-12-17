import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import toast from 'react-hot-toast'
import Button from '../../../utils/Button/button'
import SectionTabs from '../../../utils/SectionTabs/sectionTabs'
import CommonForm from '../../../utils/Form/commonform'

import useApi from '../../../hooks/useApi'
import { LoadingState } from '../../../utils/Loading/LoadingState'
import EmployeeSearchFilter from '../../../utils/EmployeeSearchFilter'

import { emptyStructureForm, getSalaryComponentFields, computeNetSalary, formatCurrency } from '../payrollFormConfig'

function SalaryStructure() {
  const { getSalaryStructure, saveSalaryStructure } = useApi()

  const [selectedEmployeeId, setSelectedEmployeeId] = useState('')
  const [loadingStructure, setLoadingStructure] = useState(false)
  const [isNew, setIsNew] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({ mode: 'onTouched', defaultValues: emptyStructureForm })

  useEffect(() => {
    if (!selectedEmployeeId) {
      reset(emptyStructureForm)
      setIsNew(false)
      return undefined
    }

    let cancelled = false
    setLoadingStructure(true)
    setIsNew(false)

    getSalaryStructure(selectedEmployeeId)
      .then((data) => {
        if (cancelled) return
        const s = data.salaryStructure
        reset({
          basicSalary: s.basicSalary,
          hra: s.hra,
          allowance: s.allowance,
          bonus: s.bonus,
          pf: s.pf,
          tax: s.tax,
          deduction: s.deduction,
        })
      })
      .catch((error) => {
        if (cancelled) return
        if (error.status === 404) {
          reset(emptyStructureForm)
          setIsNew(true)
        } else {
          toast.error(error.message)
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingStructure(false)
      })

    return () => {
      cancelled = true
    }
  }, [selectedEmployeeId, getSalaryStructure, reset])

  const values = watch()
  const previewNet = useMemo(() => computeNetSalary(values), [values])

  const onSubmit = async (formData) => {
    try {
      await saveSalaryStructure(selectedEmployeeId, formData)
      toast.success('Salary structure saved successfully.')
      setIsNew(false)
    } catch (error) {
      toast.error(error.message)
    }
  }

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
          <h3>Salary Structure</h3>
        </div>
      </div>

      <EmployeeSearchFilter id="structure-employee" label="Employee" allowAll={false} value={selectedEmployeeId} onChange={setSelectedEmployeeId} />

      {!selectedEmployeeId ? (
        <p className="form-hint">Select an employee to view or set their salary structure.</p>
      ) : loadingStructure ? (
        <LoadingState variant="inline" label="Loading salary structure" />
      ) : (
        <>
          {isNew ? (
            <div className="feedback-banner">
              No salary structure set yet for this employee. Fill in the form below to create one.
            </div>
          ) : null}

          <CommonForm
            formClassName="employee-form"
            layoutClassName="form-grid"
            fields={getSalaryComponentFields()}
            register={register}
            errors={errors}
            onSubmit={handleSubmit(onSubmit)}
          >
            <div className="payroll-net-preview">
              <span>Net Salary</span>
              <strong>{formatCurrency(previewNet)}</strong>
            </div>
            <div className="action-row">
              <Button type="submit" loading={isSubmitting}>
                {isSubmitting ? 'Saving...' : 'Save Salary Structure'}
              </Button>
            </div>
          </CommonForm>
        </>
      )}
    </div>
  )
}

export default SalaryStructure
