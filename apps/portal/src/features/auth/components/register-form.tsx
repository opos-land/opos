import { zodResolver } from '@hookform/resolvers/zod'
import { Trans, useLingui } from '@lingui/react/macro'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { PRIVACY_PATH, TERMS_PATH } from '../../../shared/config/routes'
import { Button, ErrorMessage, FormField, Input, linkClass } from '../../../shared/ui'
import { signUp } from '../api/auth'
import { registrationSchema } from '../model/registration'

/**
 * Registration: the address and the public name, no first or last name and no password; the
 * password is chosen once the link proves the address (docs/specs/0017-public-name.md, G1, U4). `onRegistered` gets the address the link went to.
 */
export function RegisterForm({
  returnTo,
  onRegistered,
}: {
  returnTo: string
  onRegistered: (email: string) => void
}) {
  const { t } = useLingui()
  const [error, setError] = useState<unknown>(null)
  const form = useForm({
    resolver: zodResolver(registrationSchema),
    defaultValues: { email: '', publicName: '' },
  })
  const { errors, isSubmitting } = form.formState
  // The longest public name an account holds (docs/specs/0017-public-name.md, U1).
  const max = 50

  const submit = form.handleSubmit(async (values) => {
    setError(null)
    const failure = await signUp(values, returnTo)
    if (failure) setError(failure)
    else onRegistered(values.email)
  })

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="flex flex-col gap-4">
      <FormField label={t`Email`} error={errors.email && t`Enter a valid email address.`}>
        {(control) => (
          <Input
            {...control}
            {...form.register('email')}
            type="email"
            autoComplete="email"
            inputMode="email"
          />
        )}
      </FormField>
      <FormField
        label={t`Public name (optional)`}
        hint={t`How do you want everyone to see you? This name stands on your profile and, when you are a speaker, in the programme.`}
        error={
          errors.publicName &&
          (errors.publicName.type === 'too_big'
            ? t`Enter up to ${max} characters.`
            : t`This field holds a character that cannot be seen. Type it again.`)
        }
      >
        {(control) => (
          <Input {...control} {...form.register('publicName')} autoComplete="nickname" />
        )}
      </FormField>
      <p className="text-muted-foreground text-sm">
        <Trans>
          By creating an account you accept the{' '}
          <Link to={TERMS_PATH} className={linkClass}>
            terms
          </Link>{' '}
          and confirm that you have read the{' '}
          <Link to={PRIVACY_PATH} className={linkClass}>
            privacy policy
          </Link>
          .
        </Trans>
      </p>
      <ErrorMessage error={error} />
      <Button disabled={isSubmitting} type="submit">
        <Trans>Create an account</Trans>
      </Button>
    </form>
  )
}
