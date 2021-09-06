
export {GradleError,ClickableOption};

abstract class GradleError extends Error{
    public possibleFix : ClickableOption;
}

type ClickableOption = [
    {
        name : string,
        callback : () => void
    }
]