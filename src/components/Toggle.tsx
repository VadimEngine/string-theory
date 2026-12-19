interface ToggleProps {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  className?: string
}

// A labelled on/off switch. The whole thing (text included) is the tap target.
export default function Toggle({ label, checked, onChange, className = 'labels-toggle' }: ToggleProps) {
  return (
    <button type="button" role="switch" aria-checked={checked}
      className={`toggle-btn ${className}`}
      onClick={() => onChange(!checked)}>
      <span className="labels-toggle-text">{label}</span>
      <span className={`toggle-track${checked ? ' on' : ''}`}>
        <span className="toggle-knob" />
      </span>
    </button>
  )
}
