/**
 * Kitul UI DeAcord (stratus-design adaptat). Vezi /dev/ui pentru toate componentele.
 * Componentele fără "use client" pot fi randate direct în Server Components.
 */
export { cx, type Tone } from "./cx";

// Server-compatibile
export { Button, buttonClass, type ButtonProps, type ButtonVariant, type ButtonSize } from "./button";
export { Spinner, type SpinnerProps } from "./spinner";
export {
  Badge,
  StatusBadge,
  ENVELOPE_STATUS,
  SIGNER_STATUS,
  type BadgeProps,
  type StatusBadgeProps,
  type EnvelopeStatus,
  type SignerStatus,
} from "./badge";
export { Chip, type ChipProps } from "./chip";
export { Message, type MessageProps, type MessageTone } from "./message";
export { Card, Section, type CardProps, type SectionProps } from "./card";
export { PageHeader, type PageHeaderProps, type Crumb } from "./page-header";
export { EmptyState, type EmptyStateProps } from "./empty-state";
export {
  KpiCard,
  QuotaBar,
  DescriptionList,
  Kbd,
  Skeleton,
  Avatar,
  initials,
  type KpiCardProps,
  type QuotaBarProps,
  type DescriptionListProps,
  type DescriptionItem,
  type SkeletonProps,
  type AvatarProps,
} from "./data";
export { TableContainer, Table, Th, Td, TableEmptyRow, type TableProps, type TdProps, type ThProps } from "./table";
export { Pagination, type PaginationProps } from "./pagination";
export { Stepper, type StepperProps, type Step } from "./stepper";
export { CodeBlock, type CodeBlockProps } from "./code-block";
export { QrCode, type QrCodeProps } from "./qr-code";
export { encodeQr, type QrEcc, type QrMatrix } from "./qr-encoder";

// Client
export { Modal, ConfirmDialog, Drawer, type ModalProps, type ConfirmDialogProps, type DrawerProps } from "./modal";
export { Dropdown, type DropdownProps, type DropdownItem, type DropdownTriggerProps } from "./dropdown";
export { Tooltip, type TooltipProps } from "./tooltip";
export { ToastProvider, useToast, type ToastApi, type ToastOptions, type ToastTone } from "./toast";
export {
  Field,
  Input,
  Textarea,
  Select,
  type FieldProps,
  type InputProps,
  type TextareaProps,
  type SelectProps,
  type SelectOption,
  type ControlSize,
} from "./field";
export {
  Checkbox,
  Switch,
  RadioGroup,
  type CheckboxProps,
  type SwitchProps,
  type RadioGroupProps,
  type RadioOption,
} from "./choice";
export { SegmentedControl, Tabs, type SegmentedControlProps, type SegmentOption, type TabsProps, type TabItem } from "./tabs";
export {
  SearchInput,
  TagInput,
  FileDrop,
  type SearchInputProps,
  type TagInputProps,
  type FileDropProps,
} from "./inputs";
export { CopyButton, copyText, type CopyButtonProps } from "./copy";
export { RelativeTime, type RelativeTimeProps } from "./relative-time";
export {
  PasswordStrength,
  passwordChecks,
  passwordScore,
  passwordValid,
  PASSWORD_MIN,
  type PasswordStrengthProps,
} from "./password-strength";
export { Caret, type CaretProps } from "./caret";
