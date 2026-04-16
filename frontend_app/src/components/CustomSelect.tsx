import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';

interface Option {
  value: string;
  label: string;
}

interface CustomSelectProps {
  value: string;
  options: Option[];
  onChange: (val: string) => void;
  placeholder?: string;
  style?: React.CSSProperties;
}

const CustomSelect: React.FC<CustomSelectProps> = ({ value, options, onChange, placeholder, style }) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find(o => o.value === value);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="custom-select-container" ref={containerRef} style={{ position: 'relative', display: 'inline-block', ...style }}>
      <div 
        className={`fsel no-arrow ${isOpen ? 'open' : ''}`} 
        onClick={() => setIsOpen(!isOpen)}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', transition: 'all 0.2s' }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {selectedOption ? selectedOption.label : placeholder || 'Select...'}
        </span>
        <ChevronDown size={14} style={{ marginLeft: 8, transition: 'transform 0.2s', transform: isOpen ? 'rotate(180deg)' : 'rotate(0)' }} />
      </div>

      {isOpen && (
        <div className="custom-select-dropdown" style={{
          position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 4, zIndex: 1000,
          background: 'var(--surface)', border: '1px solid var(--border2)', borderRadius: 'var(--r2)',
          boxShadow: '0 10px 25px -5px rgba(0,0,0,0.2)', padding: '4px', minWidth: '100%',
          maxHeight: '300px', overflowY: 'auto'
        }}>
          {options.map(opt => (
            <div 
              key={opt.value}
              className={`custom-select-option ${opt.value === value ? 'selected' : ''}`}
              onClick={() => {
                onChange(opt.value);
                setIsOpen(false);
              }}
              style={{
                padding: '8px 12px', borderRadius: 'var(--r)', cursor: 'pointer',
                fontSize: '13px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                background: opt.value === value ? 'var(--blue-bg)' : 'transparent',
                color: opt.value === value ? 'var(--blue)' : 'var(--text)',
                transition: 'background 0.1s'
              }}
              onMouseOver={(e) => {
                if (opt.value !== value) e.currentTarget.style.background = 'var(--surface2)';
              }}
              onMouseOut={(e) => {
                if (opt.value !== value) e.currentTarget.style.background = 'transparent';
              }}
            >
              <span>{opt.label}</span>
              {opt.value === value && <Check size={12} />}
            </div>
          ))}
          {options.length === 0 && (
             <div style={{ padding: '8px 12px', fontSize: '12px', color: 'var(--text3)' }}>No options</div>
          )}
        </div>
      )}
    </div>
  );
};

export default CustomSelect;
