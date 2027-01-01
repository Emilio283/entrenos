import type { ComponentProps } from "react";

export function WhatsAppIcon({ size = 22, ...props }: ComponentProps<"svg"> & { size?: number | string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
      <path fillRule="evenodd" d="M12 1a11 11 0 1 1-5.25 20.67L1 23.2l1.55-5.6A11 11 0 0 1 12 1Zm0 1.9a9.1 9.1 0 0 0-7.44 14.34l-.88 3.25 3.32-.87A9.1 9.1 0 1 0 12 2.9Z" />
      <path d="M8.3 6.65c.32 0 .55.08.7.44l1.02 2.44c.12.29.06.52-.12.76l-.8 1c-.14.18-.13.36-.01.57a9 9 0 0 0 3.98 3.44c.28.12.46.1.64-.12l1.14-1.38c.18-.23.39-.27.7-.14l2.4 1.16c.26.13.35.24.33.54-.07 1.59-1.39 2.6-2.97 2.6-2.65 0-6.46-2.66-8.42-5.92-1.14-1.91-1.05-3.62.24-4.97.34-.35.68-.42 1.17-.42Z" />
    </svg>
  );
}
