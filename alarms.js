// Each voice has a waveform, a note length and a repeating melody in Hz.
const voices = [
  ['Peaceful','Moonlight','sine',.7,392,494,587,0],
  ['Peaceful','Soft bells','sine',.5,659,784,988,784,0],
  ['Peaceful','Drift','triangle',.8,262,330,392,330],
  ['Peaceful','Dawn','sine',.6,440,554,659,880,0],
  ['Nature','Robin','sine',.11,1480,1760,1568,0,1175,1568,0,0],
  ['Nature','Raindrops','sine',.17,988,0,659,0,0,784,1319],
  ['Nature','Cuckoo','triangle',.3,784,622,0,0],
  ['Nature','Crickets','sine',.07,2350,2420,2350,2420,0,0,0,0,0],
  ['Classic','Bedside','square',.16,880,0,880,0,880,0,0],
  ['Classic','Doorbell','triangle',.65,659,523,0],
  ['Classic','Clock tower','triangle',.4,659,523,587,392,0],
  ['Classic','Telephone','square',.09,660,880,660,880,0,0,0,0],
  ['Energetic','Bounce','triangle',.18,392,784,494,988],
  ['Energetic','Launch','sawtooth',.2,330,440,554,660,0],
  ['Energetic','Arcade','square',.13,523,659,784,1047,784,659],
  ['Energetic','Sprint','triangle',.15,440,0,880,660,880],
  ['Loud','Siren','square',.42,740,988],
  ['Loud','Beacon','sawtooth',.25,1100,0,1100,0],
  ['Loud','Rapid pulse','square',.1,1200,900,1200,900,0],
  ['Loud','Wake up','sawtooth',.32,880,1320,1760,0]
]

function play(ctx, alarm, preview=false) {
  const [group,,wave,step,...notes] = voices[alarm.sound]
  const rate = ctx.sampleRate
  const buffer = ctx.createBuffer(1, Math.round(rate*step*notes.length), rate)
  const samples = buffer.getChannelData(0)
  for (let i=0; i<samples.length; i++) {
    const t = i/rate
    const hz = notes[Math.floor(t/step)]
    if (!hz) continue
    const phase = (t*hz)%1
    const shape = wave==='sine' ? Math.sin(2*Math.PI*phase)
      : wave==='triangle' ? 4*Math.abs(phase-.5)-1
      : wave==='square' ? Math.sign(phase-.5) : 2*phase-1
    const beat = (t%step)/step
    samples[i] = shape*Math.min(1,beat*30,(1-beat)*12)*Math.exp(group==='Loud' ? 0 : -2*beat)
  }
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.loop = true
  const gain = ctx.createGain()
  const level = alarm.volume/100*.32
  gain.gain.value = level
  if (alarm.fade) {
    gain.gain.setValueAtTime(level*.08,ctx.currentTime)
    gain.gain.linearRampToValueAtTime(level,ctx.currentTime+(preview?2:20))
  }
  source.connect(gain).connect(ctx.destination)
  source.start()
  if (preview) source.stop(ctx.currentTime+3)
  return () => source.stop()
}

function next(alarm,now) {
  if (alarm.minutes) return now + alarm.minutes*60000
  const date = new Date(now)
  const [hour,minute] = alarm.time.split(':').map(Number)
  date.setHours(hour,minute,0,0)
  if (+date<=now) date.setDate(date.getDate()+1)
  return +date
}

const pad = n => String(n).padStart(2,'0')
function countdown(ms) {
  const seconds = Math.ceil(ms/1000)
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(pad).join(':')
}

let show
export function openAlarms() { show?.() }

export function mountAlarms(uid) {
  const key = 'study-orbit-alarms-v1-'+uid
  const dialog = document.createElement('dialog')
  dialog.className = 'orbit-alarm'
  dialog.setAttribute('aria-label','Alarm')
  dialog.innerHTML = `
    <div class="between"><h2>Alarm</h2><button type="button" data-close>Close</button></div>
    <p>Saved in this browser. Stay signed in and keep this tab open and your device awake. Sleep, background tabs and muted audio can delay or silence alarms.</p>
    <button data-enable>Enable audio</button>
    <p role="status"></p>
    <div data-list></div>
    <form>
      <label>Schedule<select name="mode"><option value="duration">After a duration</option><option value="clock">At a time (device clock)</option></select></label>
      <div data-duration>
        <label>Minutes<input name="minutes" type="number" min="1" max="10080" required value="5"></label>
        <div class="alarm-buttons">${[5,10,15,30,45,60].map(n=>`<button type="button" data-min="${n}">${n}</button>`).join('')}</div>
      </div>
      <label hidden>Time<input name="time" type="time" required disabled></label>
      <label>Sound<select name="sound"></select></label>
      <label>Volume<input name="volume" type="range" min="1" max="100" value="60"></label>
      <label><input type="checkbox" name="fade"> Gradually increase volume</label>
      <label><input type="checkbox" name="repeat"> <span data-repeat></span></label>
      <div class="alarm-buttons"><button type="button" data-preview>Preview</button>
      <button type="submit" class="primary">Add alarm</button><button type="button" data-cancel hidden>Cancel edit</button></div>
    </form>`
  const find = selector => dialog.querySelector(selector)
  const form = find('form'), fields = form.elements, list = find('[data-list]')
  let group
  voices.forEach(([category,name],index)=>{
    if (group?.label!==category) {
      group = document.createElement('optgroup')
      group.label = category
      fields.sound.append(group)
    }
    group.append(new Option(name,index))
  })
  const status = find('[role=status]')
  let alarms = [], editing, ctx, stopPreview, ringing, silence
  const enable = find('[data-enable]')
  function audioState() {
    enable.hidden = ctx?.state==='running'
    enable.textContent = ringing ? 'Tap to hear alarm' : 'Enable audio'
  }
  function unlock() {
    try {
      if (!ctx) {
        ctx = new AudioContext()
        ctx.onstatechange = audioState
      }
      ctx.resume().catch(audioState)
      audioState()
    } catch { status.textContent = 'Audio unavailable. Only visual alerts will work.' }
  }
  function schedule() {
    const clock = fields.mode.value==='clock'
    find('[data-duration]').hidden = fields.minutes.disabled = clock
    fields.time.parentElement.hidden = fields.time.disabled = !clock
    find('[data-repeat]').textContent = clock?'Repeat daily':'Repeat after stopping'
  }
  fields.mode.onchange = schedule
  schedule()
  for (const button of dialog.querySelectorAll('[data-min]'))
    button.onclick = ()=>fields.minutes.value=button.dataset.min
  function options() {
    return {sound:+fields.sound.value,volume:+fields.volume.value,fade:fields.fade.checked}
  }
  find('[data-preview]').onclick = ()=>{
    unlock()
    stopPreview?.()
    if (ctx && !ringing) stopPreview = play(ctx,options(),true)
  }
  function reset() {
    editing = null
    form.reset()
    schedule()
    find('[type=submit]').textContent = 'Add alarm'
    find('[data-cancel]').hidden = true
  }
  find('[data-cancel]').onclick = reset
  form.onsubmit = event=>{
    event.preventDefault()
    unlock()
    stopPreview?.()
    const clock = fields.mode.value==='clock'
    const alarm = {...options(),id:editing||crypto.randomUUID(),repeat:fields.repeat.checked,
      minutes:clock?0:+fields.minutes.value,time:clock?fields.time.value:''}
    alarm.due = next(alarm,Date.now())
    alarms = alarms.filter(a=>a.id!==alarm.id).concat(alarm)
    reset()
    save()
    dialog.scrollTop = 0
  }
  function action(a,label) {
    if (label==='Edit') {
      editing = a.id
      fields.mode.value = a.minutes?'duration':'clock'
      fields.minutes.value = a.minutes||5
      fields.time.value = a.time
      fields.sound.value = a.sound
      fields.volume.value = a.volume
      fields.fade.checked = a.fade
      fields.repeat.checked = a.repeat
      schedule()
      find('[type=submit]').textContent = 'Save changes'
      find('[data-cancel]').hidden = false
      fields.mode.focus()
      return
    }
    if (editing===a.id) reset()
    if (label==='Snooze 5 min') a.due = Date.now()+300000
    else if (label==='Stop' && a.repeat) a.due = next(a,Date.now())
    else alarms = alarms.filter(item=>item!==a)
    save()
  }
  function render() {
    alarms.sort((a,b)=>a.due-b.due)
    list.replaceChildren()
    for (const a of alarms) {
      const row = document.createElement('article')
      const title = document.createElement('strong')
      title.textContent = (a.minutes?a.minutes+' min':a.time)+' · '+voices[a.sound][1]+(a.repeat?' ↻':'')
      const buttons = document.createElement('div')
      buttons.className = 'alarm-buttons'
      for (const label of a===ringing?['Snooze 5 min','Stop','Delete']:['Edit','Delete']) {
        const button = document.createElement('button')
        button.textContent = label
        button.onclick = ()=>action(a,label)
        buttons.append(button)
      }
      row.append(title,document.createElement('output'),buttons)
      list.append(row)
    }
  }
  function tick(refresh=false) {
    const now = Date.now()
    const due = alarms.find(a=>a.due<=now)
    if (due!==ringing) {
      silence?.()
      silence = null
      ringing = due
      find('[data-close]').disabled = !!due
      find('[data-preview]').disabled = !!due
      audioState()
      refresh = true
      if (due) {
        stopPreview?.()
        if (editing===due.id) reset()
        if (!dialog.open) dialog.showModal()
        dialog.scrollTop = 0
      }
    }
    if (refresh) {
      render()
      if (ringing) list.querySelector('button').focus({preventScroll:true})
    }
    if (ringing && ctx && !silence) silence = play(ctx,ringing)
    if (dialog.open) alarms.forEach((a,i)=>{
      const output = list.children[i].querySelector('output')
      const value = a===ringing?'Time’s up!':a.due<=now?'Due':countdown(a.due-now)
      if (output.textContent!==value) output.textContent = value
    })
  }
  function save() {
    try { localStorage.setItem(key,JSON.stringify(alarms)) }
    catch { status.textContent = 'Storage unavailable. Changes only apply in this tab.' }
    tick(true)
  }
  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(key)||'[]')
      alarms = saved.filter(a=>Number.isFinite(a?.due) && Number.isInteger(a.sound)
        && voices[a.sound] && a.volume>0 && a.volume<=100
        && (a.minutes>0 || /^([01]\d|2[0-3]):[0-5]\d$/.test(a.time)))
    }
    catch { status.textContent = 'Could not load saved alarms.' }
    tick(true)
  }
  function sync(event) { if (event.key===key) load() }
  function wake() {
    if (!document.hidden && ctx?.state==='suspended') ctx.resume().catch(audioState)
    tick()
  }
  // After a reload, browsers require a new user gesture to restore playback.
  function activate() {
    if (alarms.length && ctx?.state!=='running') {
      unlock()
      tick()
    }
  }
  enable.onclick = ()=>{unlock();tick()}
  show = ()=>{
    unlock()
    if (!dialog.open) dialog.showModal()
    tick()
  }
  find('[data-close]').onclick = ()=>{if (!ringing) dialog.close()}
  dialog.oncancel = event=>{if (ringing) event.preventDefault()}
  dialog.onclose = ()=>stopPreview?.()
  document.body.append(dialog)
  load()
  const timer = setInterval(tick,250)
  window.addEventListener('storage',sync)
  document.addEventListener('click',activate,true)
  document.addEventListener('visibilitychange',wake)
  return ()=>{
    clearInterval(timer)
    window.removeEventListener('storage',sync)
    document.removeEventListener('click',activate,true)
    document.removeEventListener('visibilitychange',wake)
    ctx?.close()
    dialog.remove()
    show = null
  }
}
