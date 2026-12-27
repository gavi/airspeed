import { codeLabel, parseRoom, site, resultLine } from './race.js'
const $ = (id) => document.getElementById(id)

function score(id, name, f) {
  const detail = document.createElement('strong')
  detail.textContent = resultLine(f)
  $(id).textContent = name + ' · ' + f.gates + '/9 · ' + Math.round(f.s) + ' m'
  $(id).append(detail)
}

export function lobby(race, unlock) {
  const room = $('room'),
    online = location.origin === new URL(site).origin
  let invitation = parseRoom(location.hash)
  $('multiplayer').onclick = () => race.state('menu')
  $('enter').value = invitation ? codeLabel(invitation) : ''
  $('join').onsubmit = (e) => {
    e.preventDefault()
    race.connect(false, $('enter').value)
  }
  $('link').onclick = () => $('link').select()
  $('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(race.url)
      $('copy').textContent = 'Copied'
      $('link').select()
    } catch {
      $('link').select()
      $('copy').textContent = 'Copy selected link'
    }
  }
  $('share').onclick = () =>
    navigator
      .share({ title: 'Airspeed', text: 'Race me through North Sound 🪂', url: race.url })
      .catch(() => {})
  $('share').hidden = !navigator.share
  $('leave').onclick = () => race.leave()
  room.oncancel = (e) => {
    e.preventDefault()
    race.leave()
  }
  function display(phase, detail) {
    if (phase === 'solo' || race.live) {
      room.close()
      if (phase === 'solo') {
        invitation = ''
        $('enter').value = ''
        $('join').querySelector('label').textContent = 'Or join with an invite'
        if (location.hash.startsWith('#race=') && online)
          history.replaceState(null, '', location.href.split('#')[0])
      }
      return
    }
    const ended = phase === 'error' && race.report
    const menu = phase === 'menu',
      result = phase === 'result',
      waiting = phase === 'waiting'
    $('scores').hidden = !result && !ended
    $('invite').hidden = !waiting || !race.host
    $('join').hidden = !menu || !online
    $('live').hidden = online
    $('live').href = site + location.hash
    $('leave').textContent = menu ? 'Back to start' : 'Leave room'
    const action = $('roomAction')
    action.disabled = false
    action.hidden = !online || phase === 'connecting' || waiting
    if (menu) {
      $('roomTitle').textContent = 'Race a friend'
      $('info').textContent = !online
        ? 'Multiplayer runs on the public game. Open it to create or join a room.'
        : detail ||
          (invitation
            ? 'Your friend invited you. Tap Join to meet them in the room.'
            : 'Create a two-player room and send your friend the link. Keep this screen open until they join.')
      action.textContent = 'Create room'
      action.onclick = () => race.connect(true)
      if (invitation && online) {
        $('join').querySelector('label').textContent = 'Room code'
        action.hidden = true
      }
    } else if (phase === 'error') {
      $('roomTitle').textContent = ended ? race.report.title : 'Room closed'
      $('info').textContent = detail
      action.textContent = race.host ? 'Reopen room' : 'Rejoin'
      action.onclick = () => race.connect(race.host, race.code)
    } else if (waiting || phase === 'connecting') {
      $('roomTitle').textContent = !waiting ? 'Connecting…' : race.host ? 'Invite a pilot' : 'Finding host…'
      $('info').textContent = race.host
        ? 'Share the room link or code with one friend. Stay here while they join.'
        : 'Keep this screen open. Both pilots will choose when to start.'
      $('link').value = race.url
      $('copy').textContent = 'Copy link'
      $('code').textContent = codeLabel(race.code)
    } else {
      $('roomTitle').textContent = result ? race.report.title : 'Both pilots in'
      if (result) {
        score('mine', 'You', race.report.mine)
        score('theirs', 'Rival', race.report.theirs)
      }
      const status = race.mine
        ? 'Waiting for the other pilot…'
        : race.theirs
          ? 'Your rival is ready.'
          : 'Both pilots must be ready.'
      $('info').textContent =
        (result
          ? race.report.mine.end !== 'Landed' && race.report.theirs.end !== 'Landed'
            ? 'Neither pilot landed. Most gates wins, then distance.'
            : 'Times include 3 seconds per missed gate.'
          : 'Fly through at least 6 of 9 gates and land on the island. Each miss adds 3 seconds.') +
        '\n' +
        status
      action.disabled = race.mine
      action.textContent = race.mine ? 'Ready ✓' : result ? 'Rematch' : 'Ready to race'
      action.onclick = () => {
        unlock()
        race.ready()
      }
    }
    if (!room.open) room.showModal()
  }
  return { display, invitation }
}
