import type { FormEvent, ReactNode } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, Eye, EyeOff, Lock, User } from 'lucide-react'

type LoginPageShellProps = {
  children: ReactNode
}

type LoginCardProps = {
  username: string
  password: string
  showPassword: boolean
  loading: boolean
  onUsernameChange: (value: string) => void
  onPasswordChange: (value: string) => void
  onTogglePassword: () => void
  onSubmit: (event: FormEvent) => void
}

type LoginInputProps = {
  label: string
  value: string
  type: string
  autoComplete: string
  placeholder: string
  delay: number
  icon: ReactNode
  autoFocus?: boolean
  trailing?: ReactNode
  onChange: (value: string) => void
}

export function LoginPageShell({ children }: LoginPageShellProps) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[var(--app-bg)] px-4 py-10">
      <LoginBackground />
      {children}
    </div>
  )
}

function LoginBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 z-0">
      <div className="absolute -right-32 -top-40 h-[560px] w-[560px] rounded-full bg-brand-500/[0.14] blur-[140px]" />
      <div className="absolute -bottom-48 -left-32 h-[520px] w-[520px] rounded-full bg-[var(--app-accent)]/[0.10] blur-[130px]" />
      <div className="absolute left-1/2 top-1/2 h-[320px] w-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--app-panel)]/40 blur-[120px]" />
    </div>
  )
}

export function LoginCard(props: LoginCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      className="relative z-10 w-full max-w-[400px]"
    >
      <div className="glass rounded-[28px] p-7 sm:p-9">
        <LoginBrandHeader />
        <LoginForm {...props} />
      </div>
      <p className="mt-6 text-center text-[11px] text-[var(--app-muted)]">
        MeBox · 私人媒体中心
      </p>
    </motion.div>
  )
}

function LoginBrandHeader() {
  return (
    <div className="flex flex-col items-center pb-7 text-center">
      <motion.img
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.1, type: 'spring', stiffness: 220, damping: 18 }}
        src="/brand/logo-192.png"
        alt="MeBox"
        className="mb-4 h-14 w-14 rounded-[16px] object-contain"
      />

      <motion.h1
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="font-display text-[26px] font-semibold tracking-[-0.02em] text-[var(--app-text)]"
      >
        MeBox
      </motion.h1>

      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
        className="mt-1.5 text-[12px] font-medium text-[var(--app-muted)]"
      >
        登录你的私人媒体中心
      </motion.p>
    </div>
  )
}

function LoginForm({
  username,
  password,
  showPassword,
  loading,
  onUsernameChange,
  onPasswordChange,
  onTogglePassword,
  onSubmit,
}: LoginCardProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <LoginInput
        label="用户名"
        type="text"
        value={username}
        autoComplete="username"
        placeholder="请输入您的账号"
        delay={0.4}
        icon={<User size={16} />}
        autoFocus
        onChange={onUsernameChange}
      />
      <LoginInput
        label="安全密码"
        type={showPassword ? 'text' : 'password'}
        value={password}
        autoComplete="current-password"
        placeholder="••••••••"
        delay={0.45}
        icon={<Lock size={16} />}
        trailing={<PasswordVisibilityButton visible={showPassword} onToggle={onTogglePassword} />}
        onChange={onPasswordChange}
      />
      <LoginSubmitButton loading={loading} />
    </form>
  )
}

function LoginInput({
  label,
  value,
  type,
  autoComplete,
  placeholder,
  delay,
  icon,
  autoFocus,
  trailing,
  onChange,
}: LoginInputProps) {
  return (
    <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay }}>
      <label className="mb-1.5 block text-xs font-medium text-[var(--app-muted)]">{label}</label>
      <div className="relative">
        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--app-muted)]">{icon}</span>
        <input
          type={type}
          className="w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-control-bg)] px-11 py-3.5 pr-12 text-sm text-[var(--app-text)] placeholder:text-[var(--app-muted)] outline-none transition-all duration-300 ease-apple focus:border-[var(--app-accent)] focus:bg-[var(--app-panel)] focus:ring-4 focus:ring-brand-500/15"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          required
          placeholder={placeholder}
        />
        {trailing}
      </div>
    </motion.div>
  )
}

function PasswordVisibilityButton({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)]"
      tabIndex={-1}
    >
      {visible ? <EyeOff size={16} /> : <Eye size={16} />}
    </button>
  )
}

function LoginSubmitButton({ loading }: { loading: boolean }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="pt-2">
      <button
        type="submit"
        disabled={loading}
        className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--app-command-bg)] py-3.5 text-sm font-semibold text-[var(--app-command-text)] transition-all duration-300 ease-apple hover:-translate-y-0.5 hover:opacity-90 active:translate-y-0 active:scale-[0.98] disabled:opacity-50"
      >
        {loading ? <LoginSpinnerLabel /> : <LoginReadyLabel />}
      </button>
    </motion.div>
  )
}

function LoginSpinnerLabel() {
  return (
    <span className="flex items-center gap-2">
      <svg className="h-4 w-4 animate-spin text-white" viewBox="0 0 24 24" fill="none">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
      </svg>
      正在进入系统舱...
    </span>
  )
}

function LoginReadyLabel() {
  return (
    <span className="flex items-center gap-2">
      立即开启观影之旅 <ArrowRight size={16} />
    </span>
  )
}
