import { Global, Module } from '@nestjs/common'
import { ENV, type Env } from '../../config/env'
import { FakeAttempts } from './fake-attempts.repository'
import { FakePayController } from './fake-pay.controller'
import {
  CredentialsVault,
  PaymentProviders,
  PROVIDER_MODULES,
  providerModules,
} from './payment-providers'

/**
 * The payment providers' modules behind one port, and the vault of their credentials. The shop's
 * modules ask a provider through PaymentProviders, never a module directly.
 */
@Global()
@Module({
  // The pay page of the fake provider, which every environment loads for a test account.
  controllers: [FakePayController],
  providers: [
    FakeAttempts,
    {
      provide: PROVIDER_MODULES,
      inject: [ENV, FakeAttempts],
      useFactory: (env: Env, attempts: FakeAttempts) => providerModules(env, attempts),
    },
    PaymentProviders,
    CredentialsVault,
  ],
  exports: [PaymentProviders, CredentialsVault, PROVIDER_MODULES, FakeAttempts],
})
export class PaymentsModule {}
