' Anchor Point signage - BrightSign LS3
' Copy ONLY this file to the SD card root as autorun.brs
' Full history is appended to SD:/signage-log.txt

Sub Main()
  url = "https://kootenaifire.vercel.app/signage/view/ouB2p--LmYjGu3eVvxwgMcgFX8FpzWCYmoB64mMI6t4"
  m.logPath = "SD:/signage-log.txt"
  WriteAsciiFile(m.logPath, "")
  Log("boot")

  msgPort = CreateObject("roMessagePort")
  rect = CreateObject("roRectangle", 0, 0, 1920, 1080)

  status = CreateObject("roTextWidget", rect, 4, 2, 0)
  status.SetBackgroundColor(&hFF0B1F3A)
  status.SetForegroundColor(&hFFFFFFFF)
  ShowLines(status, ["Anchor Point signage", "Enabling Ethernet DHCP...", "", ""])

  nc = CreateObject("roNetworkConfiguration", 0)
  if type(nc) <> "roNetworkConfiguration" then
    nc = CreateObject("roNetworkConfiguration", "eth0")
  endif
  if type(nc) = "roNetworkConfiguration" then
    nc.SetDHCP()
    ok = nc.Apply()
    Log("dhcp apply=" + BoolStr(ok))
  else
    Log("eth object failed")
  endif

  hotplug = CreateObject("roNetworkHotplug")
  if type(hotplug) = "roNetworkHotplug" then
    hotplug.SetPort(msgPort)
  endif

  ip = ""
  n = 0
  while n < 60
    info = GetEthInfo()
    ip = info.ip
    line = "try " + StrI(n + 1) + "/60 link=" + info.linkText + " dhcp=" + info.dhcpText + " ip=" + info.ip
    if info.ip = "" then line = line + " (none)"
    Log(line)
    ShowLines(status, ["Waiting for Ethernet IP", "link=" + info.linkText + "  dhcp=" + info.dhcpText, "IP: " + ip, "Leave powered on until an IP appears"])

    if ip <> "" then exit while
    msg = wait(2000, msgPort)
    n = n + 1
  end while

  if ip = "" then
    Log("no-ip after wait")
    ShowLines(status, ["No Ethernet IP after DHCP", "Lights can flash without a lease", "Try another switch port / DHCP network", "Or finish BrightSign network setup"])
    while true
      sleep(60000)
    end while
  endif

  Log("got-ip " + ip)
  ShowLines(status, ["IP: " + ip, "Loading signage...", "", ""])
  sleep(2000)

  config = {
    url: url
    javascript_enabled: true
    insecure_https_enabled: true
  }
  html = CreateObject("roHtmlWidget", rect, config)
  html.SetPort(msgPort)
  html.Show()
  Log("html show")

  while true
    msg = wait(0, msgPort)
    if type(msg) = "roHtmlWidgetEvent" then
      data = msg.GetData()
      if type(data) = "roAssociativeArray" and type(data.reason) = "roString" then
        line = data.reason
        if type(data.message) = "roString" then line = line + ": " + data.message
        Log(line)
        if data.reason = "load-finished" then
          status.Hide()
        else if data.reason = "load-error" then
          err = "unknown"
          if type(data.message) = "roString" then err = data.message
          ShowLines(status, ["Load error", err, "IP: " + ip, ""])
        endif
      endif
    endif
  end while
End Sub

Sub Log(message as String)
  print message
  old = ReadAsciiFile(m.logPath)
  if type(old) <> "roString" then old = ""
  WriteAsciiFile(m.logPath, old + message + chr(10))
End Sub

Sub ShowLines(status as Object, lines as Object)
  status.Clear()
  i = 0
  while i < lines.Count()
    status.PushString(lines[i])
    i = i + 1
  end while
  status.Show()
End Sub

Function BoolStr(v as Dynamic) as String
  if type(v) = "Boolean" then
    if v then return "true"
    return "false"
  endif
  if type(v) = "roString" then return v
  if type(v) = "Integer" or type(v) = "Float" then
    if v <> 0 then return "true"
    return "false"
  endif
  return type(v)
End Function

Function GetEthInfo() as Object
  out = { ip: "", linkText: "?", dhcpText: "?" }

  nc = CreateObject("roNetworkConfiguration", 0)
  if type(nc) <> "roNetworkConfiguration" then
    nc = CreateObject("roNetworkConfiguration", "eth0")
  endif
  if type(nc) <> "roNetworkConfiguration" then
    out.linkText = "no-iface"
    return out
  endif

  cfg = nc.GetCurrentConfig()
  if type(cfg) <> "roAssociativeArray" then
    out.linkText = "no-cfg"
    return out
  endif

  out.linkText = BoolStr(cfg.link)
  out.dhcpText = BoolStr(cfg.dhcp)

  ' Prefer ip4_address; some OS builds expose slightly different keys
  if type(cfg.ip4_address) = "roString" and cfg.ip4_address <> "" and cfg.ip4_address <> "0.0.0.0" then
    out.ip = cfg.ip4_address
  else if type(cfg.ip) = "roString" and cfg.ip <> "" and cfg.ip <> "0.0.0.0" then
    out.ip = cfg.ip
  endif

  return out
End Function
