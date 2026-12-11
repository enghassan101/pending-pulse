/* JNI bridge for the forecast's one-week exponential moving average.
   Primitives only; JNI's two opaque parameters are unused. */
__attribute__((visibility("default")))
double Java_io_spendingpulse_MainActivity_updateRate(void *env, void *owner,
                                                     double previous, double observed) {
    (void)env;
    (void)owner;
    return previous + 0.25 * (observed - previous);
}
