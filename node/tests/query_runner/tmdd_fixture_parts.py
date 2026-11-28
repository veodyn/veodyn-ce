TMDD_NS = "http://www.tmdd.org/303/messages"

ORG = "<organization-information><organization-id>WSDOT</organization-id></organization-information>"

TIME_1430 = "<date>20260807</date><time>143000</time><offset>+0000</offset>"
TIME_1500 = "<date>20260807</date><time>150000</time><offset>+0000</offset>"
TIME_1515 = "<date>20260807</date><time>151500</time><offset>+0000</offset>"
TIME_1530 = "<date>20260807</date><time>153000</time><offset>+0000</offset>"
TIME_1545 = "<date>20260807</date><time>154500</time><offset>+0000</offset>"


def message(root_local_name, body, namespace=TMDD_NS):
    return f'<tmdd:{root_local_name} xmlns:tmdd="{namespace}">{body}</tmdd:{root_local_name}>'
