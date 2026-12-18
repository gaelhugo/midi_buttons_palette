export class Dial {
  constructor(cc) {
    this.cc = cc
    this.value = 0
    this.previous = null
    this.name = `Dial 0${cc + 1}`
    this.held = new Set()
    this.createControls()
    this.bindRotation()
    this.bindPush()
    this.render()
  }

  // Chaque bouton rotatif utilise sa propre copie du modèle HTML.
  createControls() {
    const template = document.getElementById('dial-template')
    this.element = template.content.firstElementChild.cloneNode(true)
    this.knob = this.element.querySelector('svg')
    this.needle = this.element.querySelector('.needle')
    this.number = this.element.querySelector('.number')
    this.button = this.element.querySelector('.push')
    this.element.querySelector('.name').textContent = this.name
    this.element.querySelector('.cc').textContent = `CC-${this.cc}`
    this.knob.setAttribute('aria-label', `${this.name}, CC ${this.cc}`)
    this.button.setAttribute('aria-label', `Push dial ${this.cc + 1}`)
    this.button.setAttribute('aria-keyshortcuts', this.cc + 1)
    const ticks = this.knob.querySelector('.ticks')
    for (let i = 0; i < 40; i++) {
      const length = i % 5 === 0 ? 7 : 3
      const tick = `<path transform="rotate(${i * 9})" d="M0 -49v${length}"/>`
      ticks.insertAdjacentHTML('beforeend', tick)
    }
    document.getElementById('pads').append(this.element)
  }

  // Les valeurs MIDI vont de 0 à 127, mais la valeur cumulée peut dépasser ces limites.
  rotate(raw, mode) {
    this.value += this.steps(raw, mode)
    this.previous = raw
    this.showRotation('MIDI', raw, 0)
  }

  steps(raw, mode) {
    // Les encodeurs relatifs envoient un déplacement plutôt qu'une position.
    if (mode === 'signed') return raw < 64 ? raw : raw - 128
    if (mode === 'offset') return raw - 64
    if (mode === 'sign') return raw < 64 ? raw : 64 - raw

    // En mode cyclique, passer de 127 à 0 correspond à un pas en avant.
    if (this.previous === null) return raw
    const difference = raw - this.previous
    if (difference > 64) return difference - 128
    if (difference < -64) return difference + 128
    return difference
  }

  // Les tests à la souris et au clavier modifient l'affichage sans envoyer de message MIDI.
  simulate(value) {
    this.value = Math.round(value)
    this.showRotation('Test', value, '--')
  }

  reset(modeChanged) {
    if (modeChanged) this.previous = null
    this.value = 0
    clearTimeout(this.timer)
    this.element.classList.remove('active')
    this.render()
  }

  // Après un tour complet, seule l'aiguille revient à son point de départ.
  render() {
    const angle = (this.value % 128) * 360 / 128
    const sign = this.value < 0 ? '-' : ''
    this.needle.setAttribute('transform', `rotate(${angle})`)
    this.knob.setAttribute('aria-valuenow', this.value)
    this.number.textContent = sign + String(Math.abs(this.value)).padStart(3, '0')
  }

  showRotation(source, raw, channel) {
    this.render()
    this.showEvent(`${source} / CC-${this.cc}`, channel, raw)
    this.element.classList.add('active')
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.element.classList.remove('active'), 180)
  }

  showEvent(label, channel, value) {
    document.getElementById('event').textContent = label
    document.getElementById('channel').textContent = channel
    document.getElementById('value').textContent = value
  }

  press(source, down, message) {
    // Si le bouton physique reste enfoncé, relâcher la touche du clavier ne doit pas le désactiver.
    if (this.held.has(source) === down) return
    if (down) this.held.add(source)
    else this.held.delete(source)

    const pressed = this.held.size > 0
    this.element.classList.toggle('pressed', pressed)
    this.button.setAttribute('aria-pressed', pressed)
    this.button.textContent = pressed ? 'Held' : 'Push'

    const action = down ? 'Press' : 'Release'
    if (message) {
      this.showEvent(`${this.name} / ${action} / ${message.label}`, message.channel, message.value)
    } else {
      this.showEvent(`${this.name} / ${action} / Test`, '--', down ? 127 : 0)
    }
  }

  bindRotation() {
    let startY, startValue
    this.element.onpointerdown = event => {
      if (event.button !== 0 || !event.isPrimary) return
      this.knob.focus({ preventScroll: true })
      this.element.setPointerCapture(event.pointerId)
      startY = event.clientY
      startValue = this.value
    }
    this.element.onpointermove = event => {
      if (this.element.hasPointerCapture(event.pointerId)) {
        this.simulate(startValue + startY - event.clientY)
      }
    }
    this.knob.onkeydown = event => {
      const steps = {
        ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1,
        PageUp: 10, PageDown: -10, Home: -this.value,
      }
      if (!Object.hasOwn(steps, event.key)) return
      event.preventDefault()
      this.simulate(this.value + steps[event.key])
    }
  }

  bindPush() {
    this.button.onpointerdown = event => {
      event.stopPropagation()
      if (event.button !== 0) return
      this.button.setPointerCapture(event.pointerId)
      this.press('pointer', true)
    }
    this.button.onlostpointercapture = () => this.press('pointer', false)
    this.button.onkeydown = event => {
      if (event.key !== ' ' && event.key !== 'Enter') return
      event.preventDefault()
      this.press('button', true)
    }
    this.button.onkeyup = event => {
      if (event.key === ' ' || event.key === 'Enter') this.press('button', false)
    }
    this.button.onblur = () => this.press('button', false)
    // Un outil d'accessibilité peut déclencher un clic sans passer par la souris ou le clavier.
    this.button.onclick = event => {
      if (event.detail !== 0) return
      this.press('click', true)
      this.press('click', false)
    }
    window.addEventListener('blur', () => {
      this.press('key', false)
      this.press('pointer', false)
    })
  }
}
