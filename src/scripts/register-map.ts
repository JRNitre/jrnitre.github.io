let sequence = 0;

/** The static document already includes all descriptions and values. Only selection and trial values are live. */
export class RegisterMap extends HTMLElement {
  private ready = false;

  connectedCallback() {
    if (this.ready) return;
    const cells = Array.from(this.querySelectorAll<HTMLButtonElement>('button[data-field]'));
    const details = Array.from(this.querySelectorAll<HTMLElement>('[data-detail]'));
    if (!cells.length || !details.length) return;
    this.ready = true;
    const id = 'reg-' + ++sequence + '-';
    const width = Number(this.dataset.width);
    const reset = Number(this.dataset.reset);
    const output = this.querySelector<HTMLOutputElement>('output');
    let value = reset;

    // Arithmetic avoids the signed 32-bit coercion of JS bitwise operations.
    function read(detail: HTMLElement) {
      return Math.floor(value / 2 ** Number(detail.dataset.lo)) % 2 ** Number(detail.dataset.size);
    }
    function refresh() {
      if (!output) return;
      const hex = value.toString(16).toUpperCase().padStart(width / 4, '0');
      const binary = value.toString(2).padStart(width, '0').match(/.{4}/g)!.join(' ');
      output.value = '0x' + hex + '  ·  ' + value + '  ·  0b' + binary;
      for (const detail of details) {
        const current = read(detail);
        detail.querySelectorAll<HTMLButtonElement>('button[data-value]').forEach(option => {
          option.setAttribute('aria-pressed', String(Number(option.dataset.value) === current));
        });
        const input = detail.querySelector('input');
        if (input && input.valueAsNumber !== current) input.valueAsNumber = current;
      }
    }
    function write(detail: HTMLElement, next: number) {
      value += (next - read(detail)) * 2 ** Number(detail.dataset.lo);
      refresh();
    }
    function select(name: string) {
      for (const detail of details) detail.hidden = detail.dataset.detail !== name;
      for (const cell of cells) cell.setAttribute('aria-pressed', String(cell.dataset.field === name));
    }

    for (const detail of details) {
      detail.id = id + detail.dataset.detail;
      detail.querySelectorAll<HTMLButtonElement>('button[data-value]').forEach(option => {
        option.disabled = false;
        option.onclick = () => write(detail, Number(option.dataset.value));
      });
      const input = detail.querySelector('input');
      if (input) {
        input.oninput = () => {
          if (input.validity.valid) write(detail, input.valueAsNumber);
        };
        input.onblur = () => { input.valueAsNumber = read(detail); };
      }
    }
    for (const cell of cells) {
      cell.disabled = false;
      cell.setAttribute('aria-controls', id + cell.dataset.field);
      cell.onclick = () => select(cell.dataset.field!);
      cell.onkeydown = (event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const visible = cells.filter(item => getComputedStyle(item).display !== 'none');
        const index = visible.indexOf(cell);
        const next = event.key === 'Home' ? visible[0] : event.key === 'End' ? visible.at(-1)
          : visible[index + (event.key === 'ArrowLeft' ? -1 : 1)];
        if (next) {
          next.focus();
          select(next.dataset.field!);
        }
      };
    }
    const restore = this.querySelector<HTMLButtonElement>('.reg-restore');
    if (restore) restore.onclick = () => { value = reset; refresh(); };
    this.querySelector('.reg-details')!.setAttribute('aria-live', 'polite');
    select(this.dataset.focus!);
    refresh();
    this.classList.add('is-ready');
  }
}

if (!customElements.get('register-map')) customElements.define('register-map', RegisterMap);
