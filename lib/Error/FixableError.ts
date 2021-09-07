
export { FixableError, ClickableOption };

abstract class FixableError extends Error {
    public possibleFix: ClickableOption;
}

type ClickableOption = [
    {
        name: string,
        callback: () => void
    }
]