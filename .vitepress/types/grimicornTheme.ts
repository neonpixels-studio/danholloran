export interface GrimicornHue {
  role: string;
  dark: string;
  light: string;
  usage: string;
}

/** Grimicorn Neon is dark-only, so each hue has a single value. */
export interface GrimicornNeonHue {
  role: string;
  hex: string;
  usage: string;
  /** Readable label color for a hue too dark to read on the swatch card. */
  labelHex?: string;
}

export type GrimicornToolKind =
  "editor" | "terminal" | "git" | "notes" | "agent" | "highlighter";

export interface GrimicornToolFile {
  label: string;
  href: string;
  download: string;
}

export interface GrimicornTool {
  name: string;
  kind: GrimicornToolKind;
  featured?: boolean;
  desc: string;
  files: GrimicornToolFile[];
  install: string;
  docs: string;
}
