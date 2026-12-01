(() => {
  'use strict';

  const STORAGE_KEY = 'gerador-texto-katsutcg';
  const REQUIRED_FIELD_IDS = ['carta', 'referencia', 'pagamento'];
  const VALUE_FIELD_IDS = ['valor1', 'valor2', 'valor3', 'valor4', 'valor5'];
  const FIELD_IDS = [...REQUIRED_FIELD_IDS, ...VALUE_FIELD_IDS];
  const $ = id => document.getElementById(id);
  const form = $('cardForm');

  const status = message => { document.getElementById('status').textContent = message; };

  const multiFields = [
    { id: 'idioma', label: 'Idioma' },
    { id: 'condicao', label: 'Condição' }
  ].map(({ id, label }) => {
    const select = $(id);
    const defaults = Array.from(select.selectedOptions, option => option.value);
    const widget = typeof SlimSelect === 'function' ? new SlimSelect({
      select,
      settings: {
        ariaLabel: label,
        showSearch: false,
        closeOnSelect: false,
        keepOrder: true,
        placeholderText: 'Selecione',
        removeText: 'Remover'
      },
      events: { afterChange: updatePreview }
    }) : null;

    // A seleção visível precisa receber o foco quando o campo estiver vazio.
    const control = widget ? select.parentElement.querySelector('.ss-main') : select;
    if (widget) {
      select.required = false;
      control.setAttribute('aria-required', 'true');
    }
    return { id, label, select, defaults, widget, control };
  });

  function loadData() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
      if (saved && Array.isArray(saved.entries)) return saved;
    } catch {
      // An invalid or unavailable session starts with an empty auction.
    }
    return { entries: [], title: '', defaultDate: '' };
  }

  const data = loadData();
  let entries = data.entries;
  let editingId = null;
  let defaultDate = data.defaultDate || '';
  $('titulo').value = data.title || '';

  function save() {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
        entries,
        title: $('titulo').value,
        defaultDate
      }));
    } catch {
      status('Não foi possível salvar automaticamente neste navegador.');
    }
  }

  const formatDate = date => /^\d{4}-\d{2}-\d{2}$/.test(date || '')
    ? `${date.slice(8, 10)}/${date.slice(5, 7)}`
    : '';

  const selectionValues = value => Array.isArray(value) ? value : value ? [value] : [];
  const formatSelection = value => selectionValues(value).join(' - ');

  function cardMessage(card) {
    const values = VALUE_FIELD_IDS.map(id => (card[id] || '').trim()).filter(Boolean);
    const extraText = values.length ? `\n\n${values.join('\n')}` : '';
    return `🎴 Carta: ${card.carta || ''}
🗣️ Idioma: ${formatSelection(card.idioma)}
🧑🏻‍⚕️ Condição: ${formatSelection(card.condicao)}
💸 Referência: ${card.referencia || ''}

🗓️ Pagamento até: ${formatDate(card.pagamento)}
Pix ou Crédito até 12x (mais juros da máquina)${extraText}`;
  }

  function getValues() {
    const card = Object.fromEntries(FIELD_IDS.map(id => [id, $(id).value.trim()]));
    for (const { id, select, widget } of multiFields) {
      card[id] = widget?.getSelected() ?? Array.from(select.selectedOptions, option => option.value);
    }
    card.referenciaFonte = card.referencia;
    card.referenciaComplemento = $('referenciaComplemento').value.trim();
    card.referencia = [card.referenciaFonte, card.referenciaComplemento].filter(Boolean).join(' - ');
    return card;
  }

  function allText() {
    const title = $('titulo').value.trim();
    const cards = entries.map(cardMessage).join('\n\n--------------------\n\n');
    return title ? `${title}\n\n${cards}` : cards;
  }

  // Force the same calendar on desktop and mobile; show only DD/MM.
  const picker = flatpickr('#pagamento', {
    dateFormat: 'Y-m-d',
    altInput: true,
    altFormat: 'd/m',
    allowInput: false,
    disableMobile: true,
    locale: 'pt',
    onReady: (_, __, instance) => {
      instance.altInput.id = 'pagamento-visible';
      document.querySelector('label[for="pagamento"]').htmlFor = 'pagamento-visible';
    },
    onChange: updatePreview
  });

  function updatePreview() {
    $('preview').textContent = cardMessage(getValues());
  }

  function setMultiValues(entry) {
    for (const { id, select, defaults, widget } of multiFields) {
      const values = entry ? selectionValues(entry[id]) : defaults;
      if (widget) {
        widget.setSelected(values, false);
      } else {
        for (const option of select.options) option.selected = values.includes(option.value);
      }
    }
  }

  function resetForm() {
    editingId = null;
    form.reset();
    setMultiValues();
    picker.setDate(defaultDate, false);
    $('formTitle').textContent = 'Nova carta';
    $('submitBtn').textContent = 'Adicionar carta';
    $('cancelBtn').hidden = true;
    updatePreview();
  }

  function editEntry(id) {
    const entry = entries.find(item => item.id === id);
    if (!entry) return;

    editingId = id;
    FIELD_IDS.filter(field => field !== 'pagamento' && field !== 'referencia').forEach(field => {
      $(field).value = entry[field] || '';
    });
    setMultiValues(entry);
    const sources = Array.from($('referencia').options, option => option.value);
    const legacySource = sources.find(source => entry.referencia === source || (entry.referencia || '').startsWith(`${source} - `));
    $('referencia').value = entry.referenciaFonte || legacySource || 'Liga';
    $('referenciaComplemento').value = entry.referenciaComplemento ?? (legacySource
      ? (entry.referencia || '').slice(legacySource.length).replace(/^ - /, '')
      : entry.referencia || '');
    picker.setDate(entry.pagamento || '', false);
    $('formTitle').textContent = 'Editar carta';
    $('submitBtn').textContent = 'Salvar alterações';
    $('cancelBtn').hidden = false;
    updatePreview();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    $('carta').focus();
  }

  async function copyEntry(entry) {
    try {
      await navigator.clipboard.writeText(cardMessage(entry));
      status('Carta copiada!');
    } catch {
      status('Não foi possível copiar automaticamente. Selecione o texto da carta e use Ctrl + C.');
    }
  }
  function deleteEntry(id) {
    const entry = entries.find(item => item.id === id);
    if (!entry || !confirm(`Excluir a mensagem de ${entry.carta}?`)) return;
    entries = entries.filter(item => item.id !== id);
    if (editingId === id) resetForm();
    save();
    render();
  }

  function makeButton(label, className, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.className = className;
    button.addEventListener('click', action);
    return button;
  }

  function render() {
    const container = $('entries');
    container.replaceChildren();
    $('count').textContent = entries.length;

    if (!entries.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'Nenhuma carta adicionada ainda.';
      container.append(empty);
    }

    entries.forEach((entry, index) => {
      const article = document.createElement('article');
      article.className = 'entry';
      const header = document.createElement('div');
      header.className = 'entryhead';
      const name = document.createElement('strong');
      name.textContent = `${index + 1}. ${entry.carta}`;
      const actions = document.createElement('div');
      actions.className = 'actions';
      actions.append(
        makeButton('Copiar', '', () => copyEntry(entry)),
        makeButton('Editar', '', () => editEntry(entry.id)),
        makeButton('Excluir', 'danger', () => deleteEntry(entry.id))
      );
      header.append(name, actions);
      const text = document.createElement('pre');
      text.textContent = cardMessage(entry);
      article.append(header, text);
      container.append(article);
    });

    ['exportBtn', 'copyBtn', 'clearBtn'].forEach(id => {
      $(id).disabled = entries.length === 0;
    });
  }

  function validateTitle() {
    if ($('titulo').value.trim()) return true;
    status('Preencha o título antes de copiar ou exportar.');
    $('titulo').focus();
    return false;
  }

  form.addEventListener('input', updatePreview);
  form.addEventListener('change', updatePreview);
  $('titulo').addEventListener('input', save);
  $('cancelBtn').addEventListener('click', resetForm);

  form.addEventListener('submit', event => {
    event.preventDefault();
    const card = getValues();

    const emptySelection = multiFields.find(({ id }) => !card[id].length);
    if (emptySelection) {
      status(`Selecione pelo menos uma opção em ${emptySelection.label}.`);
      emptySelection.control.focus();
      emptySelection.widget?.open();
      return;
    }
    if (!card.pagamento) {
      status('Selecione uma data de pagamento.');
      picker.open();
      return;
    }
    if (!REQUIRED_FIELD_IDS.every(id => card[id])) {
      status('Preencha todos os campos da carta.');
      return;
    }

    if (editingId !== null) {
      entries = entries.map(entry => entry.id === editingId ? { ...entry, ...card } : entry);
    } else {
      entries.push({
        ...card,
        id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`
      });
      defaultDate = card.pagamento;
    }

    save();
    resetForm();
    render();
    status('Carta salva.');
  });

  $('exportBtn').addEventListener('click', () => {
    if (!validateTitle()) return;
    const safeTitle = $('titulo').value.trim().replace(/[\\/:*?"<>|\x00-\x1f]/g, '').replace(/[. ]+$/g, '');
    const blob = new Blob(['\ufeff', allText()], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeTitle || 'mensagens-cartas'}.txt`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  $('copyBtn').addEventListener('click', async () => {
    if (!validateTitle()) return;
    try {
      await navigator.clipboard.writeText(allText());
      status('Mensagens copiadas!');
    } catch {
      status('Não foi possível copiar automaticamente. Use o arquivo .txt.');
    }
  });

  $('clearBtn').addEventListener('click', () => {
    if (!confirm('Excluir todas as mensagens?')) return;
    entries = [];
    save();
    resetForm();
    render();
    status('Todas as cartas foram excluídas.');
  });

  resetForm();
  render();
})();



