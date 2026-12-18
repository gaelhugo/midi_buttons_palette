const storageKey = 'palette2:pushes'
const dialCount = 3

export class MidiInput {
  constructor() {
    this.access = null
    this.input = null
    this.held = new Set()
    this.bindings = JSON.parse(localStorage.getItem(storageKey) || '[]')
    this.learning = false
    this.learnButton = document.getElementById('learn')
    this.learnButton.onclick = () => this.setLearning(!this.learning)
    this.button = document.getElementById('connect')
    this.status = document.getElementById('status')
    this.hint = document.getElementById('hint')
    this.defaultHint = this.hint.textContent
  }

  // Un premier clic active l'écoute MIDI, un second l'arrête.
  async toggle() {
    if (this.access) {
      this.access.onstatechange = null
      this.access = null
      this.selectInput()
      return
    }
    if (!navigator.requestMIDIAccess) {
      this.hint.textContent = 'Web MIDI needs Chrome or Edge on localhost or HTTPS.'
      return
    }

    this.button.disabled = true
    try {
      this.access = await navigator.requestMIDIAccess()
    } catch {
      this.hint.textContent = 'MIDI unavailable. Allow MIDI in browser settings and try again.'
      return
    } finally {
      this.button.disabled = false
    }
    this.access.onstatechange = () => this.selectInput()
    this.selectInput()
  }

  // Cette méthode s'exécute aussi quand on débranche ou rebranche le contrôleur.
  selectInput() {
    const ports = this.access ? Array.from(this.access.inputs.values()) : []
    const next = ports.find(port => port.state === 'connected' && /palette/i.test(port.name))
    if (this.input && this.input !== next) {
      this.input.onmidimessage = null
      this.input.close()
    }

    if (this.input !== next) {
      this.input = next
      this.learnButton.hidden = !next
      this.setLearning(false)
    }
    this.button.textContent = this.access ? 'Disconnect' : 'Connect MIDI'
    this.status.classList.toggle('online', Boolean(next))
    if (next) {
      this.status.textContent = 'Connected'
      next.onmidimessage = event => this.receive(event.data)
    } else {
      this.status.textContent = this.access ? 'Waiting' : 'Disconnected'
      this.hint.textContent = this.access ? 'No Palette input found. Plug in your controller.' : this.defaultHint
    }
  }

  receive([status, number, value]) {
    // Dans le premier octet MIDI, les 4 premiers bits indiquent la commande et les 4 derniers le canal.
    const command = status >> 4
    const channel = status & 15
    const types = { 8: 'Note Off', 9: 'Note On', 11: 'CC' }
    const type = types[command]
    if (!type) return

    // Palette utilise le canal 0 et les CC 0, 1 et 2 pour la rotation.
    if (type === 'CC' && channel === 0 && number < dialCount) {
      this.onRotate(number, value)
      return
    }

    // Les messages Note On et Note Off d'une même note correspondent au même bouton.
    const label = type === 'CC' ? `CC ${number}` : `Note ${number}`
    const down = type !== 'Note Off' && value > 0
    const key = `${channel}:${label}`
    const message = { label, channel, value }
    if (this.learning) {
      this.learn(key, down, message)
    } else {
      const id = this.bindings.indexOf(key)
      if (id !== -1) this.push(id, down, message)
    }
  }

  // Ne déclenche qu'un événement par changement d'état, même si le bouton répète la même valeur.
  push(id, down, message) {
    if (this.held.has(id) === down) return
    if (down) {
      this.held.add(id)
      this.onPress(id, message)
    } else {
      this.held.delete(id)
      this.onRelease(id, message)
    }
  }

  // Relâche tous les boutons au début d'une configuration ou lors d'une déconnexion.
  setLearning(enabled) {
    for (const id of this.held) this.push(id, false)
    this.learning = enabled
    this.draft = []
    this.pending = null
    this.updateHint()
  }

  // Attends un appui puis un relâchement avant de passer au bouton suivant.
  learn(key, down, message) {
    if (this.pending === null) {
      if (!down || this.draft.includes(key)) return
      this.pending = key
    }
    if (key !== this.pending) return

    this.push(this.draft.length, down, message)
    if (!down) {
      this.draft.push(key)
      this.pending = null
    }

    // En cas d'annulation avant la fin, on conserve la configuration précédente.
    if (this.draft.length === dialCount) {
      this.bindings = this.draft
      localStorage.setItem(storageKey, JSON.stringify(this.bindings))
      this.learning = false
    }
    this.updateHint()
  }

  updateHint() {
    this.onLearn(this.learning ? this.draft.length : null)
    if (!this.input) return

    if (this.learning) {
      this.learnButton.textContent = 'Cancel'
      const action = this.pending ? 'Release' : 'Press'
      this.hint.textContent = `${action} hardware dial 0${this.draft.length + 1}.`
    } else if (this.bindings.length) {
      this.learnButton.textContent = 'Remap presses'
      this.hint.textContent = `${this.input.name} / Presses mapped`
    } else {
      this.learnButton.textContent = 'Learn presses'
      this.hint.textContent = 'Choose Learn presses to map the three push switches.'
    }
  }
}
