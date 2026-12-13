// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReactNode, SVGProps } from "react";

/** Shared props for the inline chrome icons. */
export type IconProps = SVGProps<SVGSVGElement>;

function Icon({ children, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={20}
      height={20}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

/** Checkmark for selected toggles. */
export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m20 6-11 11-5-5" />
    </Icon>
  );
}

/** Settings cog. */
export function GearIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </Icon>
  );
}

/** Chapter list. */
export function ListIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
    </Icon>
  );
}

/** Home / host landing surface. */
export function HomeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
    </Icon>
  );
}

/** Book details / series page. */
export function BookIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 3H20v18H6.5A2.5 2.5 0 0 1 4 18.5v-13A2.5 2.5 0 0 1 6.5 3Z" />
    </Icon>
  );
}

/** Help: opens the keyboard shortcut sheet. */
export function HelpIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.25a2.5 2.5 0 1 1 3.4 2.35c-.6.25-.9.75-.9 1.4v.25" />
      <path d="M12 17h.01" />
    </Icon>
  );
}

/** Comments / speech bubble. */
export function MessageIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
    </Icon>
  );
}

/** Enter fullscreen: corners point out. */
export function ExpandIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3" />
    </Icon>
  );
}

/** Exit fullscreen: corners point in. */
export function ShrinkIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 3v3a2 2 0 0 1-2 2H3M16 3v3a2 2 0 0 0 2 2h3M8 21v-3a2 2 0 0 0-2-2H3M16 21v-3a2 2 0 0 1 2-2h3" />
    </Icon>
  );
}

/** Previous chapter / left chevron. */
export function ChevronLeftIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m15 18-6-6 6-6" />
    </Icon>
  );
}

/** Next chapter / right chevron. */
export function ChevronRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m9 18 6-6-6-6" />
    </Icon>
  );
}

/** Start auto-advance. */
export function PlayIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 3.5v17l14-8.5-14-8.5Z" fill="currentColor" />
    </Icon>
  );
}

/** Progress-bar placement: a page frame with one highlighted edge. */
export function ProgressBarIcon({
  edge,
  ...props
}: IconProps & { edge: "left" | "top" | "right" | "bottom" | "off" }) {
  if (edge === "off") {
    return (
      <Icon {...props}>
        <rect x="3" y="4" width="18" height="16" rx="2" opacity="0.45" strokeWidth={1.5} />
        <path d="m5 19 14-14" />
      </Icon>
    );
  }

  const bar = {
    left: { x: 4.5, y: 5.5, width: 3.5, height: 13 },
    top: { x: 5.5, y: 5.5, width: 13, height: 3.5 },
    right: { x: 16, y: 5.5, width: 3.5, height: 13 },
    bottom: { x: 5.5, y: 15, width: 13, height: 3.5 },
  }[edge];

  return (
    <Icon {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2" opacity="0.45" strokeWidth={1.5} />
      <rect {...bar} rx="1.25" fill="currentColor" stroke="none" />
    </Icon>
  );
}

/** Stop auto-advance. */
export function PauseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M9 4v16M15 4v16" strokeWidth={3} />
    </Icon>
  );
}

/** Rotate the device. */
export function RotateIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M21 2v6h-6M3 22v-6h6" />
      <path d="M3.5 9a9 9 0 0 1 14.9-3.4L21 8M21 15a9 9 0 0 1-14.9 3.4L3 16" />
    </Icon>
  );
}
