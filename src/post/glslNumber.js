/** Writes a number the way GLSL wants a float: always with a decimal point. */
export const float = (value) => (Number.isInteger(value) ? `${value}.0` : `${value}`);
