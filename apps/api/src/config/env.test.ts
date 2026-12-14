import { describe, expect, it } from 'vitest'
import { authUrl, loadEnv } from './env'

const valid = {
  OPOS_ENV: 'local',
  DATABASE_URL: 'postgres://opos_app:a@127.0.0.1:54322/postgres',
  DATABASE_GLOBAL_URL: 'postgres://opos_app_global:b@127.0.0.1:54322/postgres',
  SUPABASE_URL: 'http://127.0.0.1:54321',
  SUPABASE_SECRET_KEY: 'sb_secret_local',
  SEND_EMAIL_HOOK_SECRET: `v1,whsec_${Buffer.alloc(32, 1).toString('base64')}`,
  INVITE_SECRET: 'c'.repeat(64),
  PAYMENT_CREDENTIALS_KEY: 'e'.repeat(64),
  API_URL: 'http://api.opos.localhost:3001',
  PANEL_URL: 'http://panel.opos.localhost:5173',
  PORTAL_URL: 'http://opos.localhost:5174',
  SMTP_HOST: '127.0.0.1',
  SMTP_PORT: '54325',
  MAIL_FROM: 'OPOS <no-reply@opos.localhost>',
  S3_ENDPOINT: 'http://127.0.0.1:54330',
  S3_REGION: 'local',
  S3_BUCKET: 'opos',
  S3_ACCESS_KEY_ID: 'a1b2c3',
  S3_SECRET_ACCESS_KEY: 'd'.repeat(64),
  IMGPROXY_URL: 'http://127.0.0.1:54331',
  IMGPROXY_KEY: 'e'.repeat(64),
  IMGPROXY_SALT: 'f'.repeat(64),
}

describe('loadEnv', () => {
  it('takes a valid environment', () => {
    expect(loadEnv(valid)).toMatchObject({
      SUPABASE_URL: 'http://127.0.0.1:54321',
      SUPABASE_SECRET_KEY: 'sb_secret_local',
      SMTP_PORT: 54325,
    })
  })

  describe('the bucket and the image server', () => {
    it('reads the bucket and the image server, the key and salt as bytes', () => {
      const env = loadEnv(valid)
      expect(env.S3_BUCKET).toBe('opos')
      expect(env.IMGPROXY_KEY).toEqual(Buffer.from('e'.repeat(64), 'hex'))
      expect(env.IMGPROXY_SALT).toEqual(Buffer.from('f'.repeat(64), 'hex'))
    })

    it('has imgproxy read the bucket at its own address unless told another', () => {
      expect(loadEnv(valid).IMGPROXY_BUCKET_ENDPOINT).toBe('http://127.0.0.1:54330')
      expect(
        loadEnv({ ...valid, IMGPROXY_BUCKET_ENDPOINT: 'http://s3:7070' }).IMGPROXY_BUCKET_ENDPOINT,
      ).toBe('http://s3:7070')
      expect(loadEnv({ ...valid, IMGPROXY_BUCKET_ENDPOINT: '' }).IMGPROXY_BUCKET_ENDPOINT).toBe(
        'http://127.0.0.1:54330',
      )
    })

    it.each([
      'S3_ENDPOINT',
      'S3_REGION',
      'S3_BUCKET',
      'S3_ACCESS_KEY_ID',
      'S3_SECRET_ACCESS_KEY',
      'IMGPROXY_URL',
      'IMGPROXY_KEY',
      'IMGPROXY_SALT',
    ])('refuses to start without %s, naming it', (key) => {
      expect(() => loadEnv({ ...valid, [key]: '' })).toThrow(new RegExp(key))
    })

    it.each(['not hex', 'abc', 'e'.repeat(15)])('refuses an imgproxy key of %s', (value) => {
      expect(() => loadEnv({ ...valid, IMGPROXY_KEY: value })).toThrow(/IMGPROXY_KEY/)
    })

    it('refuses a bucket name S3 would not take', () => {
      expect(() => loadEnv({ ...valid, S3_BUCKET: 'Opos_Files' })).toThrow(/S3_BUCKET/)
    })

    it.each(['dev', 'production'])('refuses a bucket over plain http on %s', (OPOS_ENV) => {
      const deployed = {
        ...valid,
        OPOS_ENV,
        NODE_EXTRA_CA_CERTS: '/ca.crt',
        DATABASE_URL:
          'postgres://opos_app.abcdefghijklmnopqrst:a@aws-0-eu-north-1.pooler.supabase.com:5432/postgres?sslmode=verify-full',
        DATABASE_GLOBAL_URL:
          'postgres://opos_app_global.abcdefghijklmnopqrst:b@aws-0-eu-north-1.pooler.supabase.com:5432/postgres?sslmode=verify-full',
      }
      expect(() => loadEnv(deployed)).toThrow(/S3_ENDPOINT/)
      expect(() =>
        loadEnv({ ...deployed, S3_ENDPOINT: 'https://s3.fr-par.scw.cloud' }),
      ).not.toThrow(/S3_ENDPOINT/)
    })
  })

  // Przelewy24 answers at two addresses of its own. Another address stands in for them in the
  // tests of its module alone: never where real money is taken or a real account is connected.
  describe('PRZELEWY24_URL and PRZELEWY24_SANDBOX_URL', () => {
    it('are unset by default, and take an address on local', () => {
      expect(loadEnv(valid).PRZELEWY24_URL).toBeUndefined()
      expect(loadEnv(valid).PRZELEWY24_SANDBOX_URL).toBeUndefined()
      const replaced = loadEnv({
        ...valid,
        PRZELEWY24_URL: 'http://127.0.0.1:9001',
        PRZELEWY24_SANDBOX_URL: 'http://127.0.0.1:9002',
      })
      expect(replaced).toMatchObject({
        PRZELEWY24_URL: 'http://127.0.0.1:9001',
        PRZELEWY24_SANDBOX_URL: 'http://127.0.0.1:9002',
      })
    })

    it.each(['dev', 'production'])('are refused where OPOS_ENV is %s', (OPOS_ENV) => {
      for (const name of ['PRZELEWY24_URL', 'PRZELEWY24_SANDBOX_URL']) {
        expect(() => loadEnv({ ...valid, OPOS_ENV, [name]: 'http://127.0.0.1:9001' })).toThrow(
          new RegExp(name),
        )
      }
    })
  })

  // Stripe answers at one address of its own; another stands in for it in the tests of its module
  // alone, as for Przelewy24.
  describe('STRIPE_URL', () => {
    it('is unset by default, and takes an address on local', () => {
      expect(loadEnv(valid).STRIPE_URL).toBeUndefined()
      expect(loadEnv({ ...valid, STRIPE_URL: 'http://127.0.0.1:9003' })).toMatchObject({
        STRIPE_URL: 'http://127.0.0.1:9003',
      })
    })

    it.each(['dev', 'production'])('is refused where OPOS_ENV is %s', (OPOS_ENV) => {
      expect(() => loadEnv({ ...valid, OPOS_ENV, STRIPE_URL: 'http://127.0.0.1:9003' })).toThrow(
        /STRIPE_URL/,
      )
    })
  })

  // The address the API calls a payment provider from, which a convention enters in the
  // provider's panel: shown on the provider account's screen where it is set.
  describe('API_EGRESS_ADDRESS', () => {
    it('is unset by default, and is an address when set', () => {
      expect(loadEnv(valid).API_EGRESS_ADDRESS).toBeUndefined()
      expect(loadEnv({ ...valid, API_EGRESS_ADDRESS: '203.0.113.7' }).API_EGRESS_ADDRESS).toBe(
        '203.0.113.7',
      )
      expect(() => loadEnv({ ...valid, API_EGRESS_ADDRESS: 'not an address' })).toThrow(
        /API_EGRESS_ADDRESS/,
      )
    })
  })

  // Production's replicas, and one more during a rollout, share Supavisor's pool of each role, so
  // each process opens fewer connections than the default (docs/specs/0020-production-deployment.md, P6).
  describe('DATABASE_POOL_MAX', () => {
    it('is 10 by default and takes a smaller number', () => {
      expect(loadEnv(valid).DATABASE_POOL_MAX).toBe(10)
      expect(loadEnv({ ...valid, DATABASE_POOL_MAX: '5' }).DATABASE_POOL_MAX).toBe(5)
    })

    // The file sweep holds one connection of the global pool for its whole run, so a pool of one
    // would leave nothing for the requests.
    it('refuses fewer than two connections and what is not a whole number', () => {
      for (const value of ['1', '0', '-3', '2.5', 'many']) {
        expect(() => loadEnv({ ...valid, DATABASE_POOL_MAX: value })).toThrow(/DATABASE_POOL_MAX/)
      }
    })
  })

  describe('RATE_LIMIT_DEFAULT', () => {
    it('is unset by default', () => {
      expect(loadEnv(valid).RATE_LIMIT_DEFAULT).toBeUndefined()
    })

    it('is a positive integer on local', () => {
      expect(loadEnv({ ...valid, RATE_LIMIT_DEFAULT: '5000' }).RATE_LIMIT_DEFAULT).toBe(5000)
    })

    it.each(['dev', 'production'])('is refused on %s, naming it', (OPOS_ENV) => {
      expect(() => loadEnv({ ...valid, OPOS_ENV, RATE_LIMIT_DEFAULT: '5000' })).toThrow(
        /RATE_LIMIT_DEFAULT/,
      )
    })

    it.each(['0', '-1', '1.5', 'many'])('refuses %s', (value) => {
      expect(() => loadEnv({ ...valid, RATE_LIMIT_DEFAULT: value })).toThrow(/RATE_LIMIT_DEFAULT/)
    })
  })

  it.each([
    'SUPABASE_URL',
    'SUPABASE_SECRET_KEY',
    'INVITE_SECRET',
    'PAYMENT_CREDENTIALS_KEY',
    'DATABASE_URL',
    'OPOS_ENV',
    'API_URL',
  ])('refuses a missing %s, naming it', (key) => {
    const source: Record<string, string | undefined> = { ...valid, [key]: undefined }

    expect(() => loadEnv(source)).toThrow(new RegExp(key))
  })

  it('refuses a SUPABASE_URL that is not an address', () => {
    expect(() => loadEnv({ ...valid, SUPABASE_URL: 'not an address' })).toThrow(/SUPABASE_URL/)
  })

  it('refuses an OPOS_ENV that names no environment', () => {
    expect(() => loadEnv({ ...valid, OPOS_ENV: 'staging' })).toThrow(/OPOS_ENV/)
  })

  it('takes OPOS_ENV local', () => {
    expect(loadEnv(valid)).toMatchObject({ OPOS_ENV: 'local' })
  })

  it('refuses a PAYMENT_CREDENTIALS_KEY shorter than 32 characters', () => {
    expect(() => loadEnv({ ...valid, PAYMENT_CREDENTIALS_KEY: 'short' })).toThrow(
      /PAYMENT_CREDENTIALS_KEY/,
    )
  })

  it.each(['INVITE_SECRET', 'SUPABASE_SECRET_KEY'])(
    'refuses a PAYMENT_CREDENTIALS_KEY equal to %s, naming no value',
    (other) => {
      const secret = 'f'.repeat(64)

      let message = ''
      try {
        loadEnv({ ...valid, PAYMENT_CREDENTIALS_KEY: secret, [other]: secret })
      } catch (error) {
        message = (error as Error).message
      }

      expect(message).toMatch(new RegExp(`PAYMENT_CREDENTIALS_KEY must differ from ${other}`))
      expect(message).not.toContain(secret)
    },
  )

  it('refuses an INVITE_SECRET equal to the secret key, naming no value', () => {
    const secret = 'd'.repeat(64)

    let message = ''
    try {
      loadEnv({ ...valid, INVITE_SECRET: secret, SUPABASE_SECRET_KEY: secret })
    } catch (error) {
      message = (error as Error).message
    }

    expect(message).toMatch(/INVITE_SECRET must differ from SUPABASE_SECRET_KEY/)
    expect(message).not.toContain(secret)
  })

  describe('the Google client', () => {
    it('is unset by default, and an empty value is unset, as a template leaves it', () => {
      for (const values of [{}, { GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' }]) {
        const env = loadEnv({ ...valid, ...values })

        expect(env.GOOGLE_CLIENT_ID).toBeUndefined()
        expect(env.GOOGLE_CLIENT_SECRET).toBeUndefined()
        expect(env.GOOGLE_REDIRECT_URI).toBeUndefined()
      }
    })

    it('reads the id and the secret together', () => {
      expect(
        loadEnv({
          ...valid,
          GOOGLE_CLIENT_ID: 'a.apps.googleusercontent.com',
          GOOGLE_CLIENT_SECRET: 'b',
        }),
      ).toMatchObject({
        GOOGLE_CLIENT_ID: 'a.apps.googleusercontent.com',
        GOOGLE_CLIENT_SECRET: 'b',
      })
    })

    it.each([
      ['GOOGLE_CLIENT_ID', { GOOGLE_CLIENT_SECRET: 'b' }],
      ['GOOGLE_CLIENT_SECRET', { GOOGLE_CLIENT_ID: 'a.apps.googleusercontent.com' }],
    ])('needs %s beside the other', (missing, values) => {
      expect(() => loadEnv({ ...valid, ...values })).toThrow(
        `${missing}: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set together`,
      )
    })

    it('takes GOOGLE_REDIRECT_URI on local, an address', () => {
      const uri = 'http://localhost:3001/auth/google/callback'

      expect(loadEnv({ ...valid, GOOGLE_REDIRECT_URI: uri }).GOOGLE_REDIRECT_URI).toBe(uri)
      expect(() => loadEnv({ ...valid, GOOGLE_REDIRECT_URI: 'localhost' })).toThrow(
        /GOOGLE_REDIRECT_URI/,
      )
    })

    it.each([
      'http://127.0.0.1:3001/auth/google/callback',
      'http://api.opos.localhost:3001/auth/google/callback',
    ])('takes %s, an http address of this machine', (uri) => {
      expect(loadEnv({ ...valid, GOOGLE_REDIRECT_URI: uri }).GOOGLE_REDIRECT_URI).toBe(uri)
    })

    it.each([
      'https://evil.example/auth/google/callback',
      'http://evil.example/auth/google/callback',
      'https://localhost:3001/auth/google/callback',
      'http://localhost.evil.example/auth/google/callback',
    ])('refuses %s, which is no http address of this machine', (uri) => {
      expect(() => loadEnv({ ...valid, GOOGLE_REDIRECT_URI: uri })).toThrow(
        'GOOGLE_REDIRECT_URI must be an http address of localhost',
      )
    })
  })

  describe('the admin application', () => {
    const admin = {
      ADMIN_URL: 'http://admin.opos.localhost:5175',
      DATABASE_ADMIN_URL: 'postgres://opos_admin:c@127.0.0.1:54322/postgres',
    }

    it('is not served by default', () => {
      const env = loadEnv(valid)

      expect(env.ADMIN_URL).toBeUndefined()
      expect(env.DATABASE_ADMIN_URL).toBeUndefined()
    })

    it('is served with its address and the connection of opos_admin', () => {
      expect(loadEnv({ ...valid, ...admin })).toMatchObject(admin)
    })

    it.each(Object.keys(admin))('refuses %s alone, naming the other', (key) => {
      const other = Object.keys(admin).find((name) => name !== key)!

      expect(() => loadEnv({ ...valid, [key]: admin[key as keyof typeof admin] })).toThrow(
        new RegExp(other),
      )
    })

    it.each(['PANEL_URL', 'PORTAL_URL'])('refuses the address of %s', (key) => {
      expect(() =>
        loadEnv({ ...valid, ...admin, ADMIN_URL: valid[key as 'PANEL_URL' | 'PORTAL_URL'] }),
      ).toThrow(/ADMIN_URL/)
    })

    it('takes an empty value as unset, as a template leaves it', () => {
      const env = loadEnv({ ...valid, ADMIN_URL: '', DATABASE_ADMIN_URL: '' })

      expect(env.ADMIN_URL).toBeUndefined()
      expect(env.DATABASE_ADMIN_URL).toBeUndefined()
    })
  })

  it('ignores the variables of the old stack', () => {
    const env = loadEnv({ ...valid, AUTH_URL: 'http://old', JWT_SECRET: 'x' })

    expect(env).not.toHaveProperty('AUTH_URL')
    expect(env).not.toHaveProperty('JWT_SECRET')
  })
  // A deployed environment reaches its project through Supavisor's session mode, with TLS verified
  // against the CA the image trusts
  // (docs/adr/0115-reach-postgres-through-supavisors-session-mode-with-verified-tls.md).
  describe('on a deployed environment', () => {
    const ref = 'abcdefghijklmnopqrst'
    const host = 'aws-0-eu-north-1.pooler.supabase.com:5432/postgres?sslmode=verify-full'
    const deployed = {
      ...valid,
      OPOS_ENV: 'dev',
      NODE_ENV: 'production',
      NODE_EXTRA_CA_CERTS: '/etc/ssl/supabase/ca.crt',
      DATABASE_URL: `postgres://opos_app.${ref}:a@${host}`,
      DATABASE_GLOBAL_URL: `postgres://opos_app_global.${ref}:b@${host}`,
      DATABASE_ADMIN_URL: `postgres://opos_admin.${ref}:c@${host}`,
      ADMIN_URL: 'https://admin.dev.opos.land',
      S3_ENDPOINT: 'https://s3.fr-par.scw.cloud',
      GOOGLE_CLIENT_ID: 'dev.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'google-secret',
    }

    it.each(['dev', 'production'])('takes OPOS_ENV %s with verified connections', (OPOS_ENV) => {
      expect(loadEnv({ ...deployed, OPOS_ENV })).toMatchObject({
        OPOS_ENV,
        DATABASE_ADMIN_URL: deployed.DATABASE_ADMIN_URL,
      })
    })

    it.each(['DATABASE_URL', 'DATABASE_GLOBAL_URL', 'DATABASE_ADMIN_URL'])(
      'refuses %s without verification, naming it and no part of it',
      (key) => {
        const unverified = deployed[key as keyof typeof deployed].replace('verify-full', 'require')

        expect(() => loadEnv({ ...deployed, [key]: unverified })).toThrow(
          `${key}: ${key} must ask for sslmode=verify-full on OPOS_ENV dev`,
        )
      },
    )

    it.each([
      ['DATABASE_URL', 'postgres'],
      ['DATABASE_URL', 'opos_admin'],
      ['DATABASE_GLOBAL_URL', 'opos_app'],
      ['DATABASE_ADMIN_URL', 'postgres'],
    ])('refuses %s naming the role %s instead of its own', (key, role) => {
      const url = deployed[key as keyof typeof deployed].replace(
        /^postgres:\/\/[\w.]+:/,
        `postgres://${role}.${ref}:`,
      )

      expect(() => loadEnv({ ...deployed, [key]: url })).toThrow(
        `${key}: ${key} must name the role`,
      )
    })

    // Supavisor tells the project from the part after the role; without it no project is named
    it.each([
      ['DATABASE_URL', 'opos_app'],
      ['DATABASE_URL', 'opos_app.short'],
      ['DATABASE_URL', `opos_app.${ref}.x`],
      ['DATABASE_GLOBAL_URL', 'opos_app_global'],
      ['DATABASE_ADMIN_URL', `opos_admin_${ref}`],
    ])('refuses %s naming %s, which names no project', (key, user) => {
      const url = deployed[key as keyof typeof deployed].replace(
        /^postgres:\/\/[\w.]+:/,
        `postgres://${user}:`,
      )

      expect(() => loadEnv({ ...deployed, [key]: url })).toThrow(
        `${key}: ${key} must name the role`,
      )
    })

    it.each([
      [
        'the direct connection',
        `postgres://opos_app.${ref}:a@db.${ref}.supabase.co:5432/postgres?sslmode=verify-full`,
      ],
      ['the transaction mode', `postgres://opos_app.${ref}:a@${host.replace(':5432/', ':6543/')}`],
    ])('refuses %s', (_, url) => {
      expect(() => loadEnv({ ...deployed, DATABASE_URL: url })).toThrow(
        "DATABASE_URL must name Supavisor's session mode",
      )
    })

    it.each(['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'])(
      'refuses to start without %s, naming no value',
      (key) => {
        const run = () => loadEnv({ ...deployed, [key]: undefined })

        expect(run).toThrow(`${key}: ${key} is required on OPOS_ENV dev`)
        expect(run).not.toThrow(/google-secret|dev\.apps/)
      },
    )

    it('refuses GOOGLE_REDIRECT_URI, which only a personal client on local needs', () => {
      expect(() =>
        loadEnv({ ...deployed, GOOGLE_REDIRECT_URI: 'http://localhost:3001/auth/google/callback' }),
      ).toThrow('GOOGLE_REDIRECT_URI is allowed only when OPOS_ENV is local')
    })

    it('refuses to start without the CA', () => {
      expect(() => loadEnv({ ...deployed, NODE_EXTRA_CA_CERTS: undefined })).toThrow(
        /NODE_EXTRA_CA_CERTS must name the project's CA certificate/,
      )
    })
  })
})

describe('authUrl', () => {
  it.each(['http://127.0.0.1:54321', 'http://127.0.0.1:54321/', 'http://127.0.0.1:54321//'])(
    'places Supabase Auth under the gateway at %s',
    (SUPABASE_URL) => {
      expect(authUrl({ SUPABASE_URL })).toBe('http://127.0.0.1:54321/auth/v1')
    },
  )
})
