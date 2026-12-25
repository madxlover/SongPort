"""Run against a local server. Synthetic rows, no contact with Soundiiz."""
import json
import time
from playwright.sync_api import sync_playwright


def check(browser, width, blocked):
    page=browser.new_page(viewport={'width':width,'height':860})
    page.set_default_timeout(6000)
    requests=[]
    errors=[]
    def mock(route):
        data=route.request.post_data_json
        requests.append(data)
        route.fulfill(json={'nbTracks':len(data['tracks']),'expiresAt':int(time.time())+500,
                            'shareUrl':'https://soundiiz.com/go/import-playlist/mock'})
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/handoff',mock)
    page.context.route('https://soundiiz.com/**',lambda r:r.fulfill(body='Mock confirmation'))
    if blocked:
        page.add_init_script('window.open=()=>null')
    page.goto('http://127.0.0.1:8765/')
    page.select_option('#quickTarget','qq')
    rows=[dict(title='Sample '+str(i),artist='Test') for i in range(201)]
    def load():
        page.set_input_files('#files',dict(name='test.json',mimeType='application/json',
                                        buffer=json.dumps(rows).encode()))
    load()
    page.wait_for_selector('#toStep2')
    page.click('#toStep2')
    page.wait_for_selector('#agree')
    assert page.is_disabled('#online') and not requests
    page.check('#agree')
    page.uncheck('#agree')
    assert not requests and page.is_disabled('#online')
    page.check('#agree')
    if blocked:
        page.click('#online')
        page.wait_for_selector('#returnCard a')
        assert '窗口没有打开' in page.inner_text('#flowState')
        page.click('#online')
        assert len(requests)==1
    else:
        with page.expect_popup() as window:
            page.click('#online')
        window.value.wait_for_url('https://soundiiz.com/**')
        assert window.value.evaluate('window.opener===null')
        window.value.close()
        page.wait_for_selector('#jumpCheck')
    assert len(requests)==1 and len(requests[0]['tracks'])==200
    assert page.evaluate('document.body.scrollWidth')<=width
    page.select_option('#split select','1')
    assert page.is_disabled('#online')
    if blocked:
        page.check('#agree')
        page.click('#online')
        page.wait_for_selector('#returnCard a')
        assert len(requests)==2 and len(requests[1]['tracks'])==1
    else:
        page.reload()
        page.locator('#resume button').first.click()
        page.click('#jumpCheck')
        assert page.input_value('#verifyScope')=='part'
        page.click('#vmFileBtn')
        page.set_input_files('#verifyFile',dict(name='verify.json',mimeType='application/json',
                                        buffer=json.dumps(rows[:200]).encode()))
        page.click('#runVerifyFile')
        page.wait_for_selector('#outcome strong')
        assert '匹配 200' in page.inner_text('#outcome')
        assert 'shareUrl' not in page.evaluate('JSON.stringify(sessionStorage)')
        page.click('#clear')
        page.get_by_text('确认清空').click()
        assert not page.evaluate('sessionStorage.getItem("songport:pending:1")')
    assert not errors,errors
    page.close()
    print(width,'blocked' if blocked else 'popup','ok')


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome')
        for w,blocked in ((320,True),(390,False),(1280,False)):
            check(browser,w,blocked)
        browser.close()
