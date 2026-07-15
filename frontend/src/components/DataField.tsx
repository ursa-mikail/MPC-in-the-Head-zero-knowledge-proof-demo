import { useState } from "react";

interface Props {
  label: string;
  value: string;
  byteLen?: number;
  accent?: "teal" | "amber" | "neutral";
  editable?: boolean;
  onChange?: (v: string) => void;
  placeholder?: string;
}

export default function DataField({
  label,
  value,
  byteLen,
  accent = "neutral",
  editable = false,
  onChange,
  placeholder,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const handleCopy = async () => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const displayValue =
    !expanded && value.length > 96 ? `${value.slice(0, 96)}…` : value;

  return (
    <div className={`data-field data-field--${accent}`}>
      <div className="data-field__head">
        <span className="data-field__label">{label}</span>
        {byteLen !== undefined && (
          <span className="data-field__len">{byteLen} bytes</span>
        )}
      </div>
      {editable ? (
        <textarea
          className="data-field__input"
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder={placeholder}
          spellCheck={false}
          rows={value.length > 96 ? 3 : 1}
        />
      ) : (
        <div className="data-field__value" title={value || undefined}>
          {value ? displayValue : <span className="data-field__empty">{placeholder ?? "—"}</span>}
        </div>
      )}
      <div className="data-field__actions">
        {value.length > 96 && !editable && (
          <button className="link-btn" onClick={() => setExpanded((e) => !e)}>
            {expanded ? "collapse" : "expand"}
          </button>
        )}
        {value && (
          <button className="link-btn" onClick={handleCopy}>
            {copied ? "copied" : "copy"}
          </button>
        )}
      </div>
    </div>
  );
}
