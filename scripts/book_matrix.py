"""Original access matrix labels and checkmarks transcribed from source pages 200–202."""
HEAD = ['Category', 'Screen', 'Action', 'Acquirer\nMaker', 'Acquirer\nChecker', 'Aggregator\nMaker', 'Aggregator\nChecker', 'MSP']


def matrix_rows(n):
    rows = []
    def add(cat, screen, actions, masks):
        for i,(act, mask) in enumerate(zip(actions, masks)):
            rows.append([cat if i == 0 else '', screen if i == 0 else '', act] + ['✓' if j in mask else '' for j in range(5)])
    if n == 200:
        add('Dashboard','Dashboard',['View'],[{0,1,2,3,4}])
        for screen in ['Device Type','Device Model','Country','Region','City']:
            add('Configuration' if screen == 'Device Type' else '',screen,['List & View'],[{0,1}])
        add('Parameter','Supporting Card Scheme',['Add','Edit','Delete','Approve/Reject'],[{0},{0},{0},{1}])
        add('','Card Group Configuration',['Add','Edit','Delete'],[{0}]*3)
        add('','EMV Terminal Data',['List & View'],[{0}])
        add('','EMV Group Configuration',['Add','Edit','Delete'],[{0}]*3)
        add('','Terminal Parameters',['Add','Edit','Delete','Approve/Reject'],[{0},{0},{0},{1}])
        add('','Parameter View',['View'],[{0,4}])
        add('Onboarding','Merchant Category',['List & View'],[{0,1}])
        add('','Merchant Group',['Add','Edit','Delete','Approve/Reject'],[{0},{0},{0},{1}])
        for screen in ['Merchant','Store']:
            add('',screen,['Add','Edit','Delete','Approve/Reject'],[{0,2},{0,2},{0,2},{1,3}])
        add('','Department',['Add'],[{0,2}])
    elif n == 201:
        add('Onboarding','Department',['Edit','Delete','Approve/Reject'],[{0,2},{0,2},{1,3}])
        add('','Terminal',['Add','Edit','Delete','Approve/Reject'],[{0,2,4},{0,2,4},{0,2,4},{1,3}])
        add('','Parameter Mapping',['Merchant Mapping','Store Mapping','Department Mapping','Terminal Mapping'],[{0}]*4)
        add('POS Monitoring','Monitoring Tiles View',['View Terminal Status'],[{0,4}])
        add('','Ticketing Screen List',['View Ticket','Update Ticket','Close Ticket'],[{0,4}]*3)
        add('','Manual Ticketing Screen',['Open Ticket','View Ticket','Update Ticket','Close Ticket'],[{0,4}]*4)
        add('','Fault Monitoring',['View Fault'],[{0,4}])
        add('','POI Terminal Locator',['View Terminal'],[{0,4}])
        reports=['SLM Call','SLM Call Violated','FLM Call','FLM Call Violated','POI Transaction','Reconciliation','Card Transaction','Fault Detail','Active Terminal','Ticket Ageing','Battery Status','Device Status','Current Status','Google Map','Terminal Archive','Incident','Faulty Terminal','Application Download','Current/Pending\nApplication Download']
        for i,screen in enumerate(reports):
            add('Reports' if i == 0 else '',screen,['Download'],[{0,1,2,3,4} if screen=='Terminal Archive' else {0,1,4}])
    else:
        add('','Key Exchange',['Download'],[{0,1,4}])
        add('','Current/Pending Key\nExchange',['Download'],[{0,1,4}])
    return [HEAD] + rows


def build_matrix(n, detected):
    rows=matrix_rows(n)
    widths=[9.5,22.2,21.1,9,9,11.1,11.1,7]
    styles=[]
    for r,row in enumerate(rows):
        style=[]
        for c,value in enumerate(row):
            bg='#ffffff';color='#677278'
            if r==0 or c==0: bg='#42786f';color='#ffffff'
            if n==200 and 7<=r<=22: bg='#e4f3ed' if c>0 else '#42786f'
            if n==201 and 12<=r<=21: bg='#cae8d8' if c>0 else '#42786f'
            if value=='✓': color='#78b779'
            style.append({'background':bg,'color':color,'bold':r==0,'align':'center' if c>=3 or c==0 else 'left'})
        styles.append(style)
    spans = [[1] * 8 for _ in rows]
    for c in [0,1]:
        start=1
        while start < len(rows):
            end=start+1
            while end<len(rows) and not rows[end][c]:
                end+=1
            spans[start][c]=end-start
            for r in range(start+1,end): spans[r][c]=0
            start=end
    x,y,w,h=detected
    return {'x':x,'y':y,'w':w,'h':h,'rows':rows,'columnWidths':widths,'rowHeights':[100*1.7/(len(rows)+.7)]+[100/(len(rows)+.7)]*(len(rows)-1),'styles':styles,'fontSize':22,'rowSpans':spans}
