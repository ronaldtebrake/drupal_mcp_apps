// A Drupal preview can replace one panel without reloading the document.
document.addEventListener('click', (event) => {
  const button = event.target.closest?.('.openui-example-metric__toggle');
  const metric = button?.closest('.openui-example-metric');
  if (!metric) return;
  const pressed = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(pressed));
  metric.toggleAttribute('data-highlighted', pressed);
});
