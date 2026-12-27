/** Bound read-only requests. A timed-out underlying request may still finish. */
export async function withReadTimeout<T>(
  request: Promise<T>,
  ms = 15000,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new Error(
                "The testnet request timed out. Please refresh and try again.",
              ),
            ),
          ms,
        );
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
