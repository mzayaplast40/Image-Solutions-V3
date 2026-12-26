"use client";

import React from "react";

export interface NeumorphicSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  clearLabel?: string;
  autoFocus?: boolean;
  className?: string;
  inputClassName?: string;
  size?: "md" | "lg";
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
}

const CARVED_SEARCH_STYLES = `
/* ===== Carved Sunken Pill Search Well ===== */
.neumorphic-search {
  position: relative;
  display: flex;
  width: 100%;
  align-items: center;
  gap: 12px;
  min-height: 44px;
  padding: 8px 16px;
  border-radius: 9999px;
  background: linear-gradient(145deg, #d7dde7 0%, #e7ebf2 100%);
  border: 1.5px solid rgba(100, 116, 139, 0.34);
  box-shadow:
    inset 5px 5px 11px rgba(100, 116, 139, 0.42),
    inset -4px -4px 10px rgba(255, 255, 255, 0.92),
    0 1px 0 rgba(255, 255, 255, 0.95),
    0 2px 6px rgba(15, 23, 42, 0.06);
  transition:
    border-color 180ms cubic-bezier(0.16, 1, 0.3, 1),
    box-shadow 180ms cubic-bezier(0.16, 1, 0.3, 1),
    background 180ms cubic-bezier(0.16, 1, 0.3, 1);
}

.neumorphic-search--lg {
  min-height: 50px;
  padding: 10px 20px;
}

.neumorphic-search:hover {
  border-color: rgba(71, 85, 105, 0.48);
}

.neumorphic-search:focus-within {
  border-color: #ef4444;
  box-shadow:
    inset 5px 5px 11px rgba(100, 116, 139, 0.42),
    inset -4px -4px 10px rgba(255, 255, 255, 0.92),
    0 0 0 3px rgba(239, 68, 68, 0.22);
}

/* ===== Dark Mode (رصاصي غامق بحواف بارزة) ===== */
.dark .neumorphic-search,
[data-theme="dark"] .neumorphic-search {
  background: linear-gradient(145deg, #1b2028 0%, #242a34 100%);
  border: 1.5px solid rgba(148, 163, 184, 0.24);
  box-shadow:
    inset 5px 5px 11px rgba(0, 0, 0, 0.78),
    inset -3px -3px 8px rgba(255, 255, 255, 0.07),
    0 1px 0 rgba(255, 255, 255, 0.1),
    0 2px 6px rgba(0, 0, 0, 0.35);
}

.dark .neumorphic-search:hover,
[data-theme="dark"] .neumorphic-search:hover {
  border-color: rgba(148, 163, 184, 0.38);
}

.dark .neumorphic-search:focus-within,
[data-theme="dark"] .neumorphic-search:focus-within {
  border-color: #ef4444;
  box-shadow:
    inset 5px 5px 11px rgba(0, 0, 0, 0.78),
    inset -3px -3px 8px rgba(255, 255, 255, 0.06),
    0 0 0 3px rgba(239, 68, 68, 0.26);
}

/* ===== Inner Elements ===== */
.neumorphic-search__icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  color: #334155;
  transition: color 180ms cubic-bezier(0.16, 1, 0.3, 1);
}

.neumorphic-search:focus-within .neumorphic-search__icon {
  color: #ef4444;
}

.dark .neumorphic-search__icon,
[data-theme="dark"] .neumorphic-search__icon {
  color: #e2e8f0;
}

.dark .neumorphic-search:focus-within .neumorphic-search__icon,
[data-theme="dark"] .neumorphic-search:focus-within .neumorphic-search__icon {
  color: #f87171;
}

.neumorphic-search__input {
  min-width: 0;
  flex: 1 1 0%;
  border: none;
  background: transparent;
  font-size: 0.875rem;
  line-height: 1.4;
  color: #0f172a;
  outline: none;
}

.dark .neumorphic-search__input,
[data-theme="dark"] .neumorphic-search__input {
  color: #ffffff;
}

.neumorphic-search__input::-webkit-search-decoration,
.neumorphic-search__input::-webkit-search-cancel-button,
.neumorphic-search__input::-webkit-search-results-button,
.neumorphic-search__input::-webkit-search-results-decoration {
  -webkit-appearance: none;
  appearance: none;
}

.neumorphic-search__clear {
  display: inline-flex;
  height: 28px;
  width: 28px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 9999px;
  background: transparent;
  color: #475569;
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}

.neumorphic-search--lg .neumorphic-search__clear {
  height: 32px;
  width: 32px;
}

.neumorphic-search__clear:hover {
  background: rgba(148, 163, 184, 0.35);
  color: #020617;
}

.neumorphic-search__clear:focus-visible {
  outline: 2px solid #ef4444;
  outline-offset: 1px;
}

.dark .neumorphic-search__clear,
[data-theme="dark"] .neumorphic-search__clear {
  color: #cbd5e1;
}

.dark .neumorphic-search__clear:hover,
[data-theme="dark"] .neumorphic-search__clear:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #ffffff;
}

@media (prefers-reduced-motion: reduce) {
  .neumorphic-search,
  .neumorphic-search__icon,
  .neumorphic-search__clear {
    transition: none !important;
  }
}
`;

export const NeumorphicSearchInput = React.forwardRef<
  HTMLInputElement,
  NeumorphicSearchInputProps
>(function NeumorphicSearchInput(
  {
    value,
    onChange,
    placeholder = "",
    ariaLabel,
    clearLabel = "Clear",
    autoFocus = false,
    className = "",
    inputClassName = "",
    size = "md",
    onKeyDown,
  },
  ref
) {
  const sizeClass = size === "lg" ? "neumorphic-search--lg" : "";

  return (
    <>
      <style>{CARVED_SEARCH_STYLES}</style>
      <div className={`neumorphic-search ${sizeClass} ${className}`.trim()}>
        <span className="neumorphic-search__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="19" height="19">
            <circle cx="11" cy="11" r="6.4" fill="none" stroke="currentColor" strokeWidth="2.1" />
            <path
              d="M15.8 15.8 20 20"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          </svg>
        </span>

        <input
          ref={ref}
          type="search"
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder=""
          aria-label={ariaLabel || placeholder || "Search"}
          className={`neumorphic-search__input ${inputClassName}`.trim()}
        />

        {value.length > 0 && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label={clearLabel}
            title={clearLabel}
            className="neumorphic-search__clear"
          >
            <svg
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        )}
      </div>
    </>
  );
});
