"""Run with Playwright and Chromium against the local site on port 8000."""
from playwright.sync_api import sync_playwright

mock = """
const currentUser={uid:'test',email:'test@example.com'}
export function initializeApp(){}
export function getAuth(){return {currentUser}}
export function onAuthStateChanged(_,fn){fn(currentUser)}
export function signInWithPopup(){}
export function GoogleAuthProvider(){}
export function signOut(){}
export function getDatabase(){}
export function ref(){}
export function onValue(_,fn){fn({exists:()=>true});return ()=>{}}
const now = Date.parse('2026-05-01T03:59:57+05:30')
let record={rev:1,data:JSON.stringify({subjects:['Math'],goal:6,sessions:[],
breakAt:now-60000,breaks:[{start:now-90000000,end:now-80000000},{start:now-600000,end:now-300000}]})}
export function get(){return {val:()=>record}}
export function runTransaction(_,fn){record=fn(record);return {committed:true}}
"""
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':375,'height':812},timezone_id='Asia/Kolkata')
    errors=[]
    page.on('pageerror',lambda error: (print(error),errors.append(error)))
    page.route('https://www.gstatic.com/firebasejs/**',lambda r:r.fulfill(content_type='text/javascript',headers={'Access-Control-Allow-Origin':'*'},body=mock))
    page.clock.install(time='2026-04-30T22:29:55Z')
    page.clock.pause_at('2026-04-30T22:29:57Z')
    page.add_init_script("""window.sounds=[]
    localStorage.setItem('study-orbit-alarms-v1-test', JSON.stringify([
      {due:Date.now()+1000,sound:0,volume:50,minutes:1}]))
    localStorage.setItem('study-orbit-alarms-v1-other','[]')
    localStorage.setItem('keep','ok')
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      sounds.push([this.context.state,this.buffer.getChannelData(0).some(x=>x!==0)])
      return start.apply(this,args)
    }""")
    page.goto('http://127.0.0.1:8000')
    page.set_default_timeout(2500)
    page.wait_for_timeout(500)
    def click(name):
        page.get_by_role('button',name=name,exact=True).first.click()
    def advance(ms):
        page.clock.fast_forward(ms)
        page.wait_for_timeout(100)
    total=page.locator('.home-break-total')
    assert '00:05:00' in total.inner_text()
    total.click()
    assert '00:05:00' in page.locator('.break-history tbody').inner_text()
    click('Back to home page')
    advance(3000)
    assert '00:00:00' in total.inner_text() and not page.locator('.hero-break').count()
    assert 'Friday, 1 May' in page.locator('h1').inner_text()
    click('Start focus')
    advance(10000)
    click('Pause')
    advance(30000)
    assert '00:00:00' in total.inner_text()
    click('Resume')
    advance(1000)
    assert '00:00:30' in total.inner_text()
    click('Open menu')
    menu=page.locator(".menu-shade")
    menu.get_by_text("Pomodoro",exact=True).first.wait_for()
    assert not menu.get_by_text("Alarm",exact=True).count()
    assert not page.locator(".alarm-open,.orbit-alarm").count()
    assert page.evaluate("""!Object.keys(localStorage).some(k=>k.startsWith('study-orbit-alarms-v1-'))
        && localStorage.keep==='ok' && sounds.length===0""")
    assert not errors
    print("Study day, date, focus, break history and alarm removal passed")
