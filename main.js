import '@fontsource-variable/space-grotesk'
import '@fontsource/ibm-plex-mono/500.css'
import './style.css'
import { Dial } from './Dial.js'
import { MidiInput } from './MidiInput.js'

const dials = [new Dial(0), new Dial(1), new Dial(2)]
const midi = new MidiInput()
const mode = document.getElementById('mode')
mode.value = localStorage.getItem('palette2:mode') || 'wrap'

// Commence ici : choisis ce qui se passe quand tu tournes, enfonces ou relâches un bouton.
// Les trois boutons ont pour identifiants 0, 1 et 2.
midi.onRotate = (id, value) => {
  dials[id].rotate(value, mode.value)
  // dials[id].value contient la valeur cumulée, même au-delà de 127 ou en dessous de 0.
}

midi.onPress = (id, message) => {
  dials[id].press('midi', true, message)
}

midi.onRelease = (id, message) => {
  dials[id].press('midi', false, message)
}

// Pendant la configuration, mets en évidence le prochain bouton à enfoncer.
midi.onLearn = id => {
  for (const dial of dials) {
    dial.element.classList.toggle('learning', dial.cc === id)
  }
}

// Commandes de l'interface
document.getElementById('connect').onclick = () => midi.toggle()
document.getElementById('reset').onclick = () => resetDisplay()
mode.onchange = () => {
  localStorage.setItem('palette2:mode', mode.value)
  resetDisplay(true)
}

function resetDisplay(modeChanged = false) {
  for (const dial of dials) dial.reset(modeChanged)
  document.getElementById('event').textContent = 'No input yet'
  document.getElementById('channel').textContent = '--'
  document.getElementById('value').textContent = '--'
}

// Les touches 1, 2 et 3 permettent de simuler les appuis sans contrôleur MIDI.
for (const event of ['keydown', 'keyup']) {
  window.addEventListener(event, e => {
    if (e.repeat || (event === 'keydown' && (e.metaKey || e.altKey || e.ctrlKey))) return
    const key = e.code.replace('Digit', '').replace('Numpad', '')
    const dial = dials[Number(key) - 1]
    if (dial) dial.press('key', event === 'keydown')
  })
}
