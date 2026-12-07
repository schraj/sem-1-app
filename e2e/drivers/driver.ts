import type { Page } from "@playwright/test";

export type Account = { email: string; password: string };

/** The sign-in form as a person sees it: its heading and each field's label and kind. */
export type SignInForm = { heading: string; fields: Array<{ label: string; kind: string }> };

/**
 * What a person does and reads, shared by both applications. Each driver does it on its own application as a user
 * would. Drivers navigate, fill in and read; they never assert, never retry, and never translate one application's
 * output into the other's.
 */
export interface Driver {
  /** Opens the sign-in form, as following "Sign in" would. */
  startSignIn(): Promise<void>;
  /** Reads the sign-in form on the current page. */
  readSignInForm(): Promise<SignInForm>;
}

export type DriverClass = new (page: Page, accounts: Record<string, Account>, mailURL: string) => Driver;
