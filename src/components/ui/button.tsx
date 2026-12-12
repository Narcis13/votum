import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { cx } from "./cx";

export type ButtonVariant = "default" | "primary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "xl";

type CommonProps = {
  variant?: ButtonVariant;
  /** sm 26px · md 32px (implicit) · lg 40px · xl 48px */
  size?: ButtonSize;
  /** Afișează un spinner, dezactivează butonul și setează aria-busy. */
  loading?: boolean;
  /** Lățime completă. */
  block?: boolean;
  /** Conținut înainte/după etichetă (ex. un glif „→”). */
  leading?: ReactNode;
  trailing?: ReactNode;
  className?: string;
  children?: ReactNode;
};

export type ButtonAsButtonProps = CommonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "className"> & {
    href?: undefined;
    ref?: Ref<HTMLButtonElement>;
  };

export type ButtonAsLinkProps = CommonProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "children" | "className" | "href"> & {
    href: string;
    /** Forțează `<a>` simplu (implicit pentru http(s):, mailto:, tel: și download). */
    external?: boolean;
    disabled?: boolean;
    prefetch?: boolean | null;
    replace?: boolean;
    scroll?: boolean;
    ref?: Ref<HTMLAnchorElement>;
  };

export type ButtonProps = ButtonAsButtonProps | ButtonAsLinkProps;

const VARIANT: Record<ButtonVariant, string> = {
  default: "",
  primary: "btn-primary",
  ghost: "btn-ghost",
  danger: "btn-danger",
};

const SIZE: Record<ButtonSize, string> = {
  sm: "btn-sm h-[26px]",
  md: "h-8",
  lg: "btn-lg h-10",
  xl: "btn-xl h-12",
};

/** Clasele unui buton — utile pentru elemente care trebuie să arate ca un buton. */
export function buttonClass({
  variant = "default",
  size = "md",
  block,
  className,
}: Pick<CommonProps, "variant" | "size" | "block" | "className"> = {}) {
  return cx("btn", VARIANT[variant], SIZE[size], block && "btn-block", className);
}

function isExternal(href: string) {
  return /^(https?:|mailto:|tel:|\/\/)/.test(href) || href.startsWith("/api/");
}

/**
 * Butonul kitului. Randează `<button>`, sau `Link`/`<a>` când primește `href`.
 * Implicit `type="button"` (folosește `type="submit"` explicit în formulare).
 */
export function Button(props: ButtonProps) {
  const {
    variant = "default",
    size = "md",
    loading = false,
    block,
    leading,
    trailing,
    className,
    children,
    ...rest
  } = props;
  const cls = buttonClass({ variant, size, block, className });
  const inner = (
    <>
      {loading ? <span className="spinner" aria-hidden /> : leading}
      {children}
      {!loading && trailing}
    </>
  );

  if (rest.href !== undefined) {
    const { href, external, disabled, prefetch, replace, scroll, ref, ...anchor } =
      rest as Omit<ButtonAsLinkProps, keyof CommonProps>;
    const inactive = disabled || loading;
    const shared = {
      ...anchor,
      className: cx(cls, inactive && "pointer-events-none"),
      "aria-disabled": inactive || undefined,
      "aria-busy": loading || undefined,
      tabIndex: inactive ? -1 : anchor.tabIndex,
    };
    if (external || isExternal(href) || anchor.download !== undefined) {
      return (
        <a ref={ref} href={href} {...shared}>
          {inner}
        </a>
      );
    }
    return (
      <Link ref={ref} href={href} prefetch={prefetch} replace={replace} scroll={scroll} {...shared}>
        {inner}
      </Link>
    );
  }

  const { type = "button", disabled, ref, ...button } = rest as Omit<
    ButtonAsButtonProps,
    keyof CommonProps
  >;
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cls}
      {...button}
    >
      {inner}
    </button>
  );
}
