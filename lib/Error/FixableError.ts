
export { FixableError, ClickableOption };

abstract class FixableError extends Error {
    public possibleFix: ClickableOption;
}

type ClickableOption = Array<
    {
        name: string,
        callback: () => Promise<void>
    }
>;
