export function createElement(markup) {
  const template = document.createElement('template');
  template.innerHTML = markup.trim();
  return template.content.firstElementChild;
}

/** Returns a setter that touches the DOM only when the value differs from the last one. */
export function onChange(apply) {
  let last;
  return (value) => {
    if (value === last) return;
    last = value;
    apply(value);
  };
}

export const textBinding = (node) => onChange((value) => (node.textContent = value));
