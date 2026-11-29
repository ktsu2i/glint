export {};

declare module "react" {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- declaration merging requires an interface.
  interface CSSProperties {
    [key: `--${string}`]: string | number | undefined;
  }
}
