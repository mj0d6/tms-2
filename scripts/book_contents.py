"""Manually transcribed and checked against source pages 3–7."""
CONTENTS = {
3: '''1.|Introduction|8
1.1|Purpose of this document|8
1.2|TMS2 Overview|8
1.3|Document Audience|8
1.4|How to use the Guide|9
1.4.1|Market Models and Configuration Approach|9
1.4.2|Common Features & Terminology|9
1.4.3|Document Structure|9
1.4.4|Appendix|10
2.|Market Models and Configuration Approach|11
2.1|Supported Market Models in TMS2|11
2.1.1|Overview|11
2.1.2|Model 1: Single-terminal Store|11
2.1.3|Model 2: Multi-terminal Store|12
2.1.4|Model 3: Multi-branch Store|12
2.1.5|Model 4: Multi-department Store|13
2.1.6|Model 5: Multi-brand Group|13
2.2|Choosing the Right Model|14
2.3|Onboarding Steps per Market Model|15
2.3.1|Model 1: Single-Terminal Store (1-1-1)|15
2.3.2|Model 2: Multi-Terminal Store (1-1-N)|15
2.3.3|Model 3: Multi-branch Store (1-N-N)|15
2.3.4|Model 4: Multi-department Store (1-N-N-N)|15
2.3.5|Model 5: Multi-brand Group (1-N-N-N-N)|16
3.|Common Features & Terminology|17
3.1|Maker & Checker Users|17
3.1.1|Maker User|17
3.1.2|Checker User|17''',
4: '''3.2|Pending & Approved Lists|18
3.2.1|Approved List|18
3.2.2|Pending List|18
3.3|Search, Filter & Sort|19
3.3.1|Search|19
3.3.2|Filter|19
3.3.3|Sort|19
3.4|Mass & Single Approval/Rejection|20
3.4.1|Single Record Approval/Rejection:|20
3.4.2|Mass Approval/Rejection:|20
4.|Access & Login|21
4.1|Login|22
4.2|Forget Password|23
4.3|Logout|24
5.|Dashboard|25
6.|Configuration|27
6.1|Device Type|28
6.1.1|List & View Device Type|28
6.2|Device Model|29
6.2.1|List & View Device Model|29
6.3|Country|30
6.3.1|List & View Country|30
6.4|Region|31
6.4.1|List & View Region|31
6.5|City|32
6.5.1|List & View City|32
7.|Parameters|33
7.1|Supported Card Scheme|34
7.1.1|Add New Supported Card Scheme|34
7.1.2|Edit & Update Supported Card Scheme|38''',
5: '''7.1.3|Delete Supported Card Scheme|41
7.2|Card Group Configuration|45
7.2.1|Add New Card Group|45
7.2.2|Edit & Update Card Group|47
7.2.3|Delete Card Group|49
7.3|EMV Terminal Data|51
7.3.1|List & View EMV Terminal Data|51
7.4|EMV Group Configuration|53
7.4.1|Add New EMV Group|53
7.4.2|Edit & Update EMV Group|55
7.4.3|Delete EMV Group|57
7.5|Terminal Parameters|59
7.5.1|Add New Terminal Parameters|59
7.5.2|Edit & Update Terminal Parameters|62
7.5.3|Delete Terminal Parameters|65
7.6|Parameter View|68
7.6.1|View Terminal Parameter|68
8.|Onboarding|69
8.1|Merchant Category|70
8.1.1|List & View Merchant Category|70
8.2|Merchant Group|71
8.2.1|Add New Merchant Group|71
8.2.2|Edit & Update Merchant Group|74
8.2.3|Delete Merchant Group|77
8.3|Merchant|80
8.3.1|Add New Merchant|80
8.3.2|Edit & Update Merchant|87
8.3.3|Delete Merchant|93
8.4|Store|99
8.4.1|Add New Store|99''',
6: '''8.4.2|Edit & Update Store|106
8.4.3|Delete Store|111
8.5|Department|116
8.5.1|Add New Department|116
8.5.2|Edit & Update Department|123
8.5.3|Delete Department|128
8.6|Terminal|133
8.6.1|Add New Terminal|133
8.6.2|Edit & Update Terminal|140
8.6.3|Delete Terminal|146
8.7|Parameter Mapping|152
8.7.1|Merchant Mapping|153
8.7.2|Store Mapping|153
8.7.3|Department Mapping|154
8.7.4|Terminal Mapping|155
9.|Reports|158
9.1.1|Available Reports|158
9.1.2|Download Report|162
10.|POS Monitoring|163
10.1|Monitoring Tiles View|163
10.1.1|View Terminal Status|163
10.2|Ticketing Screen|166
10.2.1|View Ticket|166
10.2.2|Update Ticket|168
10.2.3|Close Ticket|171
10.3|Manual Ticketing Screen|172
10.3.1|Open Ticket|172
10.3.2|Re-open Ticket|174
10.3.3|View Ticket|175
10.3.4|Update Ticket|176''',
7: '''10.3.5|Close Ticket|179
10.4|Fault Monitoring|180
10.4.1|View Faults|180
10.5|POI Terminal Locator|181
10.5.1|View Terminals|181
|Appendix|182
A.|Fields Reference|182
A.1.|Merchant Group Module|182
A.2.|Merchant Module|183
A.3.|Store Module|187
A.4.|Department Module|191
A.5.|Terminal Module|195
B.|User Access Matrix|200
C.|User Access Form & Standards|203''',
}


def contents_lines(page: int):
    result = []
    start = {3: 397, 4: 245, 5: 295, 6: 245, 7: 295}[page]
    for i, row in enumerate(CONTENTS[page].splitlines()):
        number, title, target = row.split('|')
        depth = number.rstrip('.').count('.')
        x = 135 if depth == 0 else 145 if depth == 1 else 172
        tx = 195 if depth == 0 else 222 if depth == 1 else 272
        if not number:
            tx = x
        result.append({'x': x, 'y': start + i * 52.2, 'w': 1378 - x, 'titleX': tx, 'number': number, 'title': title, 'page': int(target), 'bold': False, 'size': 26.5, 'color': '#747b80'})
    return result
