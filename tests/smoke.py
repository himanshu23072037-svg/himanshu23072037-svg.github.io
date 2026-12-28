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
    page.locator(".menu-shade").get_by_text("Alarm",exact=True).click()
    dialog=page.locator('dialog.orbit-alarm')
    assert dialog.evaluate("d=>d.scrollWidth<=d.clientWidth")
    def field(name):
        return dialog.locator('[name='+name+']')
    for i in range(20):
        field('sound').select_option(str(i))
        click('Preview')
    assert all(sound[1] for sound in page.evaluate('sounds.slice(-20)'))
    for n in [5,10,15,30,45,60]:
        click(str(n))
        assert field('minutes').input_value()==str(n)
    field('minutes').fill('1')
    field('volume').fill('12')
    field('fade').check()
    field('repeat').check()
    click('Add alarm')
    field('mode').select_option('clock')
    field('time').fill('04:03')
    click('Add alarm')
    click('Edit')
    assert field('volume').input_value()=='12' and field('fade').is_checked()
    click('Save changes')
    click('Close')
    count=page.evaluate('sounds.length')
    advance(60000)
    assert dialog.is_visible() and page.evaluate('sounds.length')==count+1
    click('Stop')
    advance(60000)
    click('Snooze 5 min')
    advance(19000)
    click('Stop')
    advance(281000)
    click('Stop')
    click('Delete')
    assert not dialog.locator('article').count()
    click('Close')
    click('Alarm')
    assert dialog.is_visible() and not errors
    for _ in range(2):
        field('minutes').fill('1')
        click('Add alarm')
    page.reload()
    page.locator('.alarm-open').wait_for()
    click('Alarm')
    assert dialog.locator('article').count()==2
    assert dialog.locator('output').first.inner_text()=='00:01:00'
    click('Close')
    advance(90000)  # delayed callbacks after suspension
    assert dialog.is_visible()
    click('Stop')
    assert dialog.locator('output').inner_text()=='Time’s up!'
    click('Stop')
    assert not dialog.locator('article').count()
    assert not errors
    field('mode').select_option('clock')
    field('time').fill('04:12')
    field('repeat').check()
    click('Add alarm')
    click('Close')
    advance(180000)
    click('Stop')
    assert dialog.locator('output').inner_text().startswith('23:59:')
    click('Delete')
    assert not errors

    # Real browser timers, no simulated clock. Seed an alarm close to its deadline.
    live=browser.new_page()
    live.on('pageerror',lambda error:errors.append(error))
    live.route('https://www.gstatic.com/firebasejs/**',lambda r:r.fulfill(content_type='text/javascript',headers={'Access-Control-Allow-Origin':'*'},body=mock))
    live.add_init_script("""localStorage.setItem('study-orbit-alarms-v1-test',JSON.stringify([
      {id:'real',sound:0,volume:30,minutes:1,due:Date.now()+4000}]))
      const start=AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start=function(...args){
        window.playback={state:this.context.state,loop:this.loop,when:Date.now()}
        return start.apply(this,args)
      }""")
    live.goto('http://127.0.0.1:8000')
    live.locator('.alarm-open').click()
    live.locator('.orbit-alarm [data-close]').click()
    live.get_by_text('Time’s up!',exact=True).wait_for(timeout=6500)
    assert live.evaluate("""playback.state==='running' && playback.loop &&
      playback.when>=JSON.parse(localStorage.getItem('study-orbit-alarms-v1-test'))[0].due""")
    live.get_by_role('button',name='Stop',exact=True).click()
    assert not errors
    print('Study day, breaks, alarm controls, persistence and audio checks passed')
