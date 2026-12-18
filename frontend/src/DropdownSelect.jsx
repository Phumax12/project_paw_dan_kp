import { useEffect, useRef, useState } from 'react'

export default function DropdownSelect({ id, value, options, onChange, placeholder, required = false }) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [opensAbove, setOpensAbove] = useState(false)
  const containerRef = useRef(null)
  const optionRefs = useRef([])

  const selectedOption = options.find((option) => option.value === value)
  const firstEnabledIndex = options.findIndex((option) => !option.disabled)
  const selectedIndex = options.findIndex((option) => option.value === value && !option.disabled)

  useEffect(() => {
    if (!open) return undefined

    const handlePointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])

  useEffect(() => {
    if (open && activeIndex >= 0) {
      optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' })
    }
  }, [activeIndex, open])

  const openMenu = (index = selectedIndex >= 0 ? selectedIndex : firstEnabledIndex) => {
    const bounds = containerRef.current?.getBoundingClientRect()
    const menuHeight = Math.min(240, window.innerHeight * 0.42)
    setOpensAbove(Boolean(bounds && window.innerHeight - bounds.bottom < menuHeight + 12 && bounds.top > menuHeight))
    setActiveIndex(index)
    setOpen(true)
  }

  const moveActive = (startIndex, direction) => {
    for (let offset = 1; offset <= options.length; offset += 1) {
      const index = (startIndex + direction * offset + options.length) % options.length
      if (!options[index].disabled) {
        setActiveIndex(index)
        return
      }
    }
  }

  const chooseOption = (option) => {
    if (option.disabled) return
    onChange(option.value)
    setOpen(false)
  }

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        openMenu()
      } else {
        moveActive(activeIndex, event.key === 'ArrowDown' ? 1 : -1)
      }
      return
    }

    if (event.key === 'Home' || event.key === 'End') {
      if (!open) return
      event.preventDefault()
      const indexes = options
        .map((option, index) => option.disabled ? -1 : index)
        .filter((index) => index >= 0)
      if (indexes.length) setActiveIndex(event.key === 'Home' ? indexes[0] : indexes[indexes.length - 1])
      return
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (!open) {
        openMenu()
      } else if (options[activeIndex]) {
        chooseOption(options[activeIndex])
      }
      return
    }

    if (event.key === 'Escape' && open) {
      event.preventDefault()
      setOpen(false)
    }

    if (event.key === 'Tab') setOpen(false)
  }

  return (
    <div ref={containerRef} className={`customer-select${open ? ' is-open' : ''}`}>
      <button
        id={id}
        type="button"
        className="customer-select-trigger"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-listbox`}
        aria-activedescendant={open && activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined}
        aria-required={required || undefined}
        onClick={() => open ? setOpen(false) : openMenu()}
        onKeyDown={handleKeyDown}
      >
        <span>{selectedOption?.label || placeholder}</span>
        <span className="customer-select-chevron" aria-hidden="true" />
      </button>
      {open && <div id={`${id}-listbox`} className={`customer-select-menu${opensAbove ? ' opens-above' : ''}`} role="listbox" aria-labelledby={id}>
        {options.map((option, index) => (
          <div
            key={option.value}
            id={`${id}-option-${index}`}
            ref={(element) => { optionRefs.current[index] = element }}
            className={`customer-select-option${activeIndex === index ? ' is-active' : ''}${option.value === value ? ' is-selected' : ''}${option.disabled ? ' is-disabled' : ''}`}
            role="option"
            aria-selected={option.value === value}
            aria-disabled={option.disabled || undefined}
            onPointerMove={() => { if (!option.disabled) setActiveIndex(index) }}
            onClick={() => chooseOption(option)}
          >
            {option.label}
          </div>
        ))}
      </div>}
    </div>
  )
}
