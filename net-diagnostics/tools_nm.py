"""NETworkManager tools copied in spirit, our own code (stdlib only)."""
import io, json, re, socket, struct, subprocess, time, urllib.request, urllib.error
import concurrent.futures, ipaddress

DNS_RE = re.compile(r"(A|AAAA|CNAME|MX|NS|PTR|SRV|TXT|SOA)\s+", re.I)
PORT_NAMES = {
    21:"FTP",22:"SSH",23:"Telnet",25:"SMTP",53:"DNS",67:"DHCP",68:"DHCP",69:"TFTP",
    80:"HTTP",110:"POP3",123:"NTP",135:"MS-RPC",139:"NetBIOS",143:"IMAP",161:"SNMP",
    162:"SNMP trap",389:"LDAP",427:"SLP",443:"HTTPS",445:"SMB",465:"SMTPS",514:"Syslog",
    515:"LPD",520:"RIP",587:"SMTP submit",593:"MS-RPC",631:"IPP/Print",636:"LDAPS",
    993:"IMAPS",995:"POP3S",1080:"SOCKS",1194:"OpenVPN",1433:"MSSQL",1434:"MSSQL Mon",
    1701:"L2TP",1723:"PPTP",1812:"RADIUS",1813:"RADIUS Acct",2049:"NFS",2181:"ZooKeeper",
    3268:"MS Global Catalog",3269:"MS GC SSL",3306:"MySQL",3389:"RDP",3690:"Subversion",
    4369:"Erlang epmd",5060:"SIP",5061:"SIPS",5432:"PostgreSQL",5900:"VNC",6379:"Redis",
    6667:"IRC",8080:"HTTP Alt",8443:"HTTPS Alt",853:"DoT",8888:"HTTP Alt",9090:"UI",
    10000:"Webmin",11211:"Memcached",27017:"MongoDB",49152:"Dynamic",
}
PROFILE_PORTS = {
    "web": [80,443,8080,8443,8000,8888],
    "mail": [25,465,587,110,995,143,993],
    "file": [21,22,69,139,445,2049,873,5000],
    "remote": [22,23,3389,5900,593,135,445],
    "common": [21,22,23,25,53,80,110,139,143,443,445,3306,3389,5432,8080],
    "dns": [53,853],
}
ICMP_TYPES = {0:"Echo Reply",3:"Destination Unreachable",5:"Redirect",8:"Echo Request",11:"Time Exceeded",13:"Timestamp",14:"Timestamp Reply"}

def _run(args, timeout=30):
    try:
        p = subprocess.run(args, capture_output=True, timeout=timeout,
            creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
        def dec(b):
            if not b: return ""
            for e in ("utf-8","cp866","cp1251"):
                try: return b.decode(e)
                except: pass
            return b.decode("cp866","replace")
        return p.returncode, (dec(p.stdout)+dec(p.stderr)).strip()
    except Exception as e:
        return -1,str(e)

def dns_lookup(host, server="", rtype="A"):
    rtype=(rtype or "A").upper()
    args=["nslookup","-type="+rtype]
    if server: args.append(server)
    args.append(host)
    rc,out=_run(args,timeout=20)
    return out or f"nslookup code {rc}"

def traceroute(host, max_hops=20, timeout_ms=1500):
    rc,out=_run(["tracert","-d","-w",str(timeout_ms),"-h",str(max_hops),host],timeout=max_hops*3+20)
    hops=[]
    for line in out.splitlines():
        m=re.match(r"\s*(\d+)\s+(.+?)\s{2,}(\S+)?\s*$",line)
        if m:
            hops.append({"n":int(m.group(1)),"times":m.group(2).strip(),"host":(m.group(3) or "")})
        elif re.match(r"\s*\d+\s+",line):
            hops.append({"n":999,"times":line.strip(),"host":""})
    return {"raw":out,"hops":hops}

def parse_ports(text, profile=""):
    text=(text or "").strip()
    if profile in PROFILE_PORTS: return list(PROFILE_PORTS[profile])
    ports=set()
    for tok in re.split(r"[\s,;]+",text):
        if not tok: continue
        m=re.match(r"^(\d+)-(\d+)$",tok)
        if m:
            a,b=int(m.group(1)),int(m.group(2))
            if 0<=a<=65535 and 0<b<=65535 and b-a<=1000:
                ports.update(range(min(a,b),max(a,b)+1))
            continue
        if tok.isdigit():
            v=int(tok)
            if 0<=v<=65535: ports.add(v)
    return sorted(ports)

def port_name(port):
    return PORT_NAMES.get(int(port),"")

def port_scan(hosts, ports, timeout=1.2, workers=64):
    hosts=[h.strip() for h in re.split(r"[\s,;]+",hosts or "") if h.strip()]
    results=[]
    jobs=[(h,p) for h in hosts for p in ports]
    def probe(job):
        h,p=job; t0=time.time()
        try:
            with socket.create_connection((h,p),timeout=timeout):
                return {"host":h,"port":p,"state":"open","service":port_name(p),"ms":round((time.time()-t0)*1000)}
        except ConnectionRefusedError:
            return {"host":h,"port":p,"state":"closed","service":port_name(p),"ms":round((time.time()-t0)*1000)}
        except socket.timeout:
            return {"host":h,"port":p,"state":"filtered","service":port_name(p),"ms":None}
        except Exception as e:
            return {"host":h,"port":p,"state":"error: "+str(e)[:60],"service":port_name(p),"ms":None}
    if not jobs: return results
    with concurrent.futures.ThreadPoolExecutor(max_workers=min(workers,len(jobs))) as ex:
        for r in ex.map(probe,jobs):
            if r["state"]=="open": results.append(r)
            elif r["state"]=="closed": results.append(r)
    results.sort(key=lambda x:(x["host"],x["port"]))
    return results

def subnet_calc(cidr_or_ip="192.168.1.0/24", mask_or_prefix="255.255.255.0"):
    s=(cidr_or_ip or "").strip()
    if "/" in s:
        net=ipaddress.ip_network(s,strict=False)
    elif mask_or_prefix and "/" not in str(mask_or_prefix) and "." in str(mask_or_prefix) and re.fullmatch(r"[\d.]+",str(mask_or_prefix).strip()):
        net=ipaddress.ip_network(f"{s}/{mask_or_prefix.strip()}",strict=False)
    elif mask_or_prefix and str(mask_or_prefix).isdigit():
        net=ipaddress.ip_network(f"{s}/{mask_or_prefix.strip()}",strict=False)
    else:
        net=ipaddress.ip_network(s+"/24",strict=False)
    total=net.num_addresses
    hosts=max(total-2,0) if total>2 else total
    first=str(net.network_address+1) if total>2 else str(net.network_address)
    last=str(net.broadcast_address-1) if total>2 else str(net.broadcast_address)
    return {"network":str(net.network_address),"broadcast":str(net.broadcast_address),
        "netmask":str(net.netmask),"prefix":net.prefixlen,"first":first,"last":last,
        "hosts":hosts,"num_addresses":total,"wildcard":str(net.hostmask)}

def bits_calc(text=""):
    """Parse '1 KB', '10 Mbit', '512 B' -> bps/bits/bytes."""
    m=re.match(r"^\s*([\d.,]+)\s*([a-zA-Z]*)\s*$",text or "")
    if not m: return None
    val=float(m.group(1).replace(",","."))
    unit=m.group(2).lower()
    mult={"":1,"b":8,"bit":1,"bits":1,"kbit":1000,"mkbit":1000000,"mbit":1000000,"gbit":1000000000,
          "kb":8000,"mb":8000000,"gb":8000000000,"tb":8000000000000,
          "kbyte":8000,"mbyte":8000000,"gbyte":8000000000,"byte":8,"bytes":8}
    # correct keys below
    mult={"":1,"b":8,"bit":1,"bits":1,"kbit":1000,"mbit":1000000,"gbit":1000000000,"tbit":1000000000000,
          "kb":8000,"mb":8000000,"gb":8000000000,"tb":8000000000000,"byte":8,"bytes":8,"kbyte":8000,"mbyte":8000000,"gbyte":8000000000}
    if unit not in mult: return None
    bits=val*mult[unit]
    return {"input":text,"bits":bits,"bytes":bits/8,"kbit":bits/1000,"mbit":bits/1e6,"gbit":bits/1e9,"kb":bits/8000,"mb":bits/8000000,"gb":bits/8000000000}

def sntp_lookup(server="pool.ntp.org"):
    pkt=bytearray(48); pkt[0]=0x23; pkt[2]=6; pkt[3]=0xEC; pkt[4]=0x20
    now_ntp=time.time()+2208988800
    sec=int(now_ntp); frac=int((now_ntp-sec)*4294967296)
    struct.pack_into("!II", pkt, 40, sec, frac)
    t0=time.time(); t1=now_ntp
    s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM); s.settimeout(4)
    t0=time.time()
    try:
        s.sendto(bytes(pkt),(server,123)); data,addr=s.recvfrom(512)
        rtt=(time.time()-t0)*1000
        def ts(off):
            sec,frac=struct.unpack("!II",data[off:off+8])
            return sec-2208988800+frac/4294967296.0 if sec else 0
        originate=ts(24); receive=ts(32); transmit=ts(40)
        t4=time.time()
        if not originate: originate=t1-2208988800
        disp=data[2]; stratum=data[1]; mode=data[0]&0b111
        offset=None
        if transmit and receive:
            offset=((receive-originate)+(transmit-t4))/2
        return {"server":server,"stratum":stratum,"poll":disp,"mode":mode,"rtt_ms":round(rtt,1),
                "offset_sec":round(offset,3) if offset is not None else None,
                "local_time":time.strftime("%Y-%m-%d %H:%M:%S"),
                "server_transmit":time.strftime("%Y-%m-%d %H:%M:%S",time.gmtime(transmit)) if transmit else ""}
    except Exception as e:
        return {"error":f"{server}: {e}"}
    finally:
        try: s.close()
        except: pass

def ip_geolocation(ip=""):
    urls=[]
    if ip: urls=[f"https://ipwho.is/{ip}", f"https://ipapi.co/{ip}/json/"]
    else: urls=["https://ipwho.is/","https://ipapi.co/json/"]
    last=""
    for u in urls:
        try:
            req=urllib.request.Request(u,headers={"User-Agent":"NetDiagnostics/2.5"})
            d=json.loads(urllib.request.urlopen(req,timeout=10).read().decode("utf-8","replace"))
            if d.get("success")==False and "message" in d: last=d["message"]; continue
            return {"ip":d.get("ip",ip),"city":d.get("city",""),"region":d.get("region",""),
                    "country":d.get("country_name") or d.get("country",""),"zip":d.get("postal",""),
                    "lat":d.get("latitude") or d.get("lat"),"lon":d.get("longitude") or d.get("lon"),
                    "isp":d.get("connection",{}).get("org","") if isinstance(d.get("connection"),dict) else d.get("org",""),
                    "asn":d.get("connection",{}).get("asn","") if isinstance(d.get("connection"),dict) else d.get("as","")}
        except Exception as e: last=str(e)
    return {"error":last or "failed","ip":ip}

WHOIS_SERVERS={"google.com":"whois.google.com","microsoft.com":"whois.marketingops.com"}
def whois_lookup(query):
    q=(query or "").strip()
    if not q: return "empty"
    # IP via ARIN needs exact-match prefix; plain query is ambiguous
    if re.fullmatch(r"[0-9.]+|[0-9A-Fa-f:]+:", q or "") or re.fullmatch(r"\d+\.\d+\.\d+\.\d+", q or ""):
        q = "n + " + q

    server = "whois.arin.net"
    if " " not in q and "." in q and not re.fullmatch(r"\d+\.\d+\.\d+\.\d+", q):
        last=q.rsplit(".",1)[-1].lower()
        mapping={"com":"whois.verisign-grs.com","net":"whois.verisign-grs.com","org":"whois.pir.org","info":"whois.aims.net","ru":"whois.tcinet.ru","su":"whois.tcinet.ru","de":"whois.denic.de","io":"whois.nic.io","co":"whois.nic.co","me":"whois.nic.me","app":"whois.nic.google","dev":"whois.nic.google","xyz":"whois.nic.xyz","top":"whois.nic.top","site":"whois.nic.site","online":"whois.nic.online"}
        server=mapping.get(last,"whois.iana.org")
    try:
        s=socket.create_connection((server,43),timeout=8)
        s.settimeout(8)
        s.sendall((q+"\r\n").encode("utf-8","ignore"))
        data=b""
        while len(data)<20000:
            try: chunk=s.recv(4096)
            except Exception: break
            if not chunk: break
            data+=chunk
        s.close()
        text=data.decode("utf-8","replace")
        # follow referral for domains
        m=re.search(r"Registrar WHOIS Server:\s*(\S+)",text,re.I)
        ref=(m.group(1).lower() if m else "")
        if m and ref!=server and ref not in ("whois.iana.org","iana.org"):
            try:
                s2=socket.create_connection((ref,43),timeout=8); s2.settimeout(8)
                s2.sendall((q+"\r\n").encode())
                d2=b""
                while len(d2)<20000:
                    try: c=s2.recv(4096)
                    except Exception: break
                    if not c: break
                    d2+=c
                s2.close()
                t2=d2.decode("utf-8","replace")
                if len(t2)>len(text): text=t2
            except Exception: pass
        # keep useful lines
        lines=[]
        for ln in text.splitlines():
            if re.match(r"\s*(>>>|%|#|Whois|NOTICE|Terms|TERMS|Please|query|Query the)",ln): continue
            if re.match(r"\s*(Domain Name|Registry Domain ID|Registrar:|Registrar URL|Creation Date|Updated Date|Registry Expiry Date|Registrar Registration Expiration Date|Name Server|DNSSEC:|OrgName|Organization|NetRange|CIDR|NetName|Created|Updated|Country|StateProvince|Address|PostalCode|Phone|Email|Registrant|Admin|Tech|Status:|ReferralServer|NetType|ASName|ASNumber|Comment:|Remarks?:)",ln,re.I):
                lines.append(ln.strip())
            if len(lines)>=80: break
        return "\n".join(lines) if lines else text[:4000]
    except Exception as e:
        return f"WHOIS error ({server}): {e}"

def parse_net_connections():
    rc,out=_run(["netstat","-ano"],timeout=20)
    rows=[]
    for line in out.splitlines():
        p=line.split()
        if len(p)<4: continue
        proto=p[0].upper()
        if proto not in ("TCP","UDP"): continue
        try: pid=int(p[-1])
        except: continue
        local=p[1]; remote=p[2] if len(p)>2 else ""; state=p[3] if proto=="TCP" and len(p)>=5 else ""
        def split_ep(ep):
            if ep.startswith("["):
                m=re.match(r"\[(.*)\]:(\d+)$",ep); return (m.group(1),int(m.group(2))) if m else (ep,"")
            if ":" in ep:
                a,b=ep.rsplit(":",1)
                try: return a,int(b)
                except: return a,b
            return ep,""
        lip,lport=split_ep(local); rip,rport=split_ep(remote)
        rows.append({"proto":proto,"local_ip":lip,"local_port":lport,"remote_ip":rip,"remote_port":rport,"state":state,"pid":pid})
    return rows

def parse_listeners():
    rows=parse_net_connections()
    return [r for r in rows if r["state"].upper()=="LISTENING" or (r["proto"]=="UDP" and r["remote_ip"] in ("0.0.0.0","::","*"))]

def mdns_discover(timeout_sec=4):
    # Minimal mDNS query for _services._dns-sd._udp.local + common service types via UDP 5353
    results=[]
    queries=[b"\x00\x00\x01\x00\x00\x01\x00\x00\x00\x00\x00\x00\x08_services\x07_dns-sd\x04_udp\x05local\x00\x00\x0c\x00\x01"]
    try:
        s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM)
        s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)
        try: s.setsockopt(socket.IPPROTO_IP,socket.IP_ADD_MEMBERSHIP,socket.inet_aton("224.0.0.251")+socket.inet_aton("0.0.0.0"))
        except Exception: pass
        s.settimeout(timeout_sec)
        for q in queries: s.sendto(q,("224.0.0.251",5353))
        end=time.time()+timeout_sec
        while time.time()<end:
            try:
                data,addr=s.recvfrom(4096)
                # crude name extraction
                names=re.findall(rb"[ -~]{3,}",data)
                txt=" ".join(n.decode(errors="ignore") for n in names)
                if txt and txt not in [r.get("raw","") for r in results]:
                    results.append({"from":addr[0],"raw":txt[:300]})
            except socket.timeout: break
            except Exception: break
    except Exception as e:
        return [{"from":"","raw":f"error: {e}"}]
    finally:
        try: s.close()
        except: pass
    if not results: results.append({"from":"","raw":"(no mDNS answers)"})
    return results[:50]

def wake_on_lan(mac):
    mac=re.sub(r"[^0-9A-Fa-f]","",mac or "")
    if len(mac)!=12: return False,"bad MAC"
    try:
        raw=bytes.fromhex(mac)
        packet=b"\xff"*6+raw*16
        s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM)
        s.setsockopt(socket.SOL_SOCKET,socket.SO_BROADCAST,1)
        for ip in ("255.255.255.255",):
            s.sendto(packet,(ip,9)); s.sendto(packet,(ip,7))
        s.close(); return True,"sent to 255.255.255.255:9/7  MAC "+mac
    except Exception as e: return False,str(e)

def get_hosts_info():
    path=r"C:\Windows\System32\drivers\etc\hosts"
    try: txt=open(path,encoding="utf-8",errors="replace").read()
    except Exception as e: return f"error: {e}"
    return txt

def wifi_networks():
    rc,out=_run(["netsh","wlan","show","networks","mode=bssid"],timeout=20)
    if "Wireless" in out and ("not present" in out.lower() or "отсутствует" in out.lower()):
        return {"raw":out,"networks":[]}
    # parse loosely (EN/RU labels vary) - keep blocks
    nets=[]; cur=None
    for line in out.splitlines():
        s=line.strip()
        m=re.match(r"(?:SSID\s*\d*\s*:|Имя\s+сети\s*\d*\s*:)\s*(.*)",s)
        if m:
            if cur: nets.append(cur)
            cur={"ssid":m.group(1).strip(),"bssid":"","signal":"","channel":"","auth":"","enc":""}
            continue
        if cur is None: continue
        low=s.lower()
        if "bssid" in low or "bss" in low: cur["bssid"]=s.split(":",1)[-1].strip()
        elif "сигнал" in low or "signal" in low: cur["signal"]=s.split(":",1)[-1].strip()
        elif "канал" in low or "channel" in low: cur["channel"]=s.split(":",1)[-1].strip()
        elif "проверка подлинности" in low or "authentication" in low: cur["auth"]=s.split(":",1)[-1].strip()
        elif "шифрование" in low or "encryption" in low: cur["enc"]=s.split(":",1)[-1].strip()
    if cur: nets.append(cur)
    return {"raw":out,"networks":nets}

def get_adapters_info():
    script=(
        "$ErrorActionPreference='SilentlyContinue';"
        "Get-NetAdapter | ForEach-Object { $s = Get-NetIPConfiguration -InterfaceIndex $_.ifIndex -ErrorAction SilentlyContinue;"
        " [PSCustomObject]@{ Name=$_.Name; Desc=$_.InterfaceDescription; Status=$_.Status; Link=$_.LinkSpeed; MAC=$_.MacAddress;"
        " IPv4=($s.IPv4Address.IPAddress -join ';'); GW=($s.IPv4DefaultGateway.NextHop -join ';'); DNS=($s.DNSServer.ServerAddresses -join ';') } }"
        " | ConvertTo-Csv -NoTypeInformation"
    )
    rc,out=_run(["powershell.exe","-NoProfile","-NonInteractive","-Command",script],timeout=40)
    rows=[]
    if out and "Name" in out.splitlines()[0]:
        try:
            import csv as _csv
            for row in _csv.DictReader(io.StringIO(out)):
                rows.append({k:(v or "").strip() for k,v in row.items()})
        except Exception: pass
    return rows

def get_firewall_status():
    rc,out=_run(["netsh","advfirewall","show","allprofiles","state"],timeout=20)
    return out

def parse_neighbor():
    rc,out=_run(["arp","-a"],timeout=15)
    return out

def ip_to_int(ip):
    try: return int(ipaddress.ip_address(ip))
    except: return None
