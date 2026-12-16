#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Internet diagnostics — desktop app (Windows, Python + Tkinter).

Run without building:  python app.py
Headless check:        python app.py --selftest
Headless speed test:   python app.py --speedtest
Build .exe:            build.bat  (needs PyInstaller: pip install pyinstaller)
"""
import concurrent.futures
import csv
import ctypes
import io
import ipaddress
import json
import locale
import os
import queue  # noqa: F401  (kept for compatibility)
import re
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import urllib.error
try:
    import tools_nm
except Exception:
    tools_nm = None

try:
    import tkinter as tk
    from tkinter import messagebox, scrolledtext, ttk
    import tkinter.font as tkfont
except Exception:  # pragma: no cover
    tk = None

APP_TITLE = "Net Diagnostics"
VERSION = "2.5"

# ---------------------------------------------------------------- settings

def settings_path():
    base = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~")
    folder = os.path.join(base, "NetDiagnostics")
    try:
        os.makedirs(folder, exist_ok=True)
    except Exception:
        folder = os.path.expanduser("~")
    return os.path.join(folder, "settings.json")


def detect_language():
    loc = ""
    try:
        loc = locale.getlocale()[0] or ""
    except Exception:
        pass
    if not loc:
        try:
            loc = locale.setlocale(locale.LC_CTYPE, "") or ""
        except Exception:
            loc = ""
    if not loc:
        loc = os.environ.get("LANG", "") or ""
    code = loc.split("_")[0].split("-")[0].lower()
    if code in LANGUAGES:
        return code
    return "en"


def load_settings():
    data = {}
    try:
        with open(settings_path(), "r", encoding="utf-8") as f:
            data = json.load(f) or {}
    except Exception:
        data = {}
    lang = data.get("lang") if data.get("lang") in LANGUAGES else detect_language()
    theme = data.get("theme") if data.get("theme") in THEMES else "light"
    return {"lang": lang, "theme": theme}


def save_settings():
    try:
        with open(settings_path(), "w", encoding="utf-8") as f:
            json.dump(SETTINGS, f, ensure_ascii=False, indent=2)
    except Exception:
        pass


# ---------------------------------------------------------------- languages

LANGUAGES = {
    "en": "English",
    "ru": "Русский",
    "es": "Español",
    "pt": "Português",
    "de": "Deutsch",
    "fr": "Français",
    "zh": "简体中文",
    "ja": "日本語",
    "ko": "한국어",
}

STRINGS = {
"en": {
 "app_title": "Internet Diagnostics", "run_diagnostics": "▶  Run diagnostics",
 "speed_test": "Internet speed", "ping_monitor_start": "Start ping monitor",
 "ping_monitor_stop": "Stop ping monitor", "save_report": "Save report",
 "admin_yes": "Administrator: yes", "admin_no": "Administrator: no (some fixes are unavailable)",
 "relaunch_admin": "Restart as administrator", "language": "Language", "theme": "Theme",
 "theme_light": "Light", "theme_dark": "Dark", "theme_ocean": "Ocean", "theme_forest": "Forest", "theme_sunset": "Sunset",
 "results": "Check results", "status_col": "Status", "detail_col": "Check / details",
 "fixes": "Fix problems", "log_title": "Log", "chart_title": "Speed graph",
 "chart_download": "Download speed", "chart_ping": "Ping (latency)",
 "chart_current": "Current: {v:.1f} {unit}", "chart_avg": "Average: {v:.1f} {unit}", "chart_max": "Max: {v:.1f} {unit}",
 "chart_no_data": "No data yet. Run a speed test or ping monitor.",
 "unit_mbps": "Mbit/s", "unit_ms": "ms",
 "ready_hint": "Ready. Click “Run diagnostics”.",
 "diag_started": "=== Diagnostics started ===", "diag_done": "=== Diagnostics finished ===",
 "diag_running": "Diagnostics running…", "all_ok": "All good: no problems found.",
 "issues_found": "Issues found: {n}. See the results and the fix buttons below.",
 "progress_adapters": "Getting network adapters…", "progress_gateway": "Checking gateway {host}…",
 "progress_dns": "Checking name resolution (DNS)…", "progress_internet": "Checking external servers (ping)…",
 "progress_http": "Checking HTTP/HTTPS…", "progress_public": "Getting public IP…",
 "check_adapters": "Network adapters", "adapters_not_found": "No adapters found.",
 "no_adapter_ip": "No adapter with an IP address. Check the cable / Wi-Fi.",
 "apipa_only": "{name}: only a 169.254.x.x address — DHCP did not give an IP. Try “Renew IP address”.",
 "adapter_ok": "{name}: {ips}",
 "gateway_name": "Gateway ({host})", "default_gateway": "Default gateway",
 "gateway_not_set": "Not set. This is normal if the IP is set manually.",
 "gateway_no_response": "Gateway does not respond. The problem is between this PC and the router (Wi-Fi/cable).",
 "packet_loss": "Packet loss: {detail}",
 "ping_detail": "avg {avg} ms (min {min}, max {max}), loss {lost}%, received {recv}/{sent}",
 "dns_name": "Name resolution (DNS)", "dns_ok": "www.google.com → {ip} ({ms:.0f} ms)",
 "dns_fail": "Names do not resolve. Try “Flush DNS cache” or change DNS to 8.8.8.8.",
 "internet_name": "Internet (ping 8.8.8.8)", "internet_loss": "There is packet loss: {detail}",
 "internet_no_ping": "The server does not answer ping (it may be blocked). Checking HTTP below.",
 "http_name": "HTTP/HTTPS (Google)", "http_ok": "Response {code} in {ms:.0f} ms",
 "http_unexpected": "Unexpected response: {code}",
 "http_fail": "No response. Internet is unavailable or port 443 is blocked.",
 "public_ip_name": "Public IP address", "public_ip_fail": "Could not detect it (service unavailable).",
 "dns_servers_name": "Adapter DNS servers", "dns_strange": "Strange DNS: {list}",
 "status_ok": "● OK", "status_warn": "▲ Warning", "status_fail": "✕ ERROR",
 "internal_error": "Internal error: {err}",
 "fix_flushdns": "Flush DNS cache", "fix_flushdns_confirm": "Flush the Windows DNS cache? The connection will stay up.",
 "fix_renew": "Renew IP address (release/renew)", "fix_renew_confirm": "Release and renew the IP address? The network connection will drop for a few seconds.",
 "fix_proxy": "Reset proxy settings", "fix_proxy_confirm": "Reset the system proxy settings (WinHTTP)?",
 "fix_dns_google": "Set DNS to 8.8.8.8 / 1.1.1.1", "fix_dns_google_confirm": "Set DNS 8.8.8.8 and 1.1.1.1 on all interfaces?",
 "fix_dns_dhcp": "DNS automatic (DHCP)", "fix_dns_dhcp_confirm": "Return to automatic DNS on all interfaces?",
 "fix_winsock": "Reset Winsock", "fix_winsock_confirm": "Reset the Winsock network stack? A reboot is required; some programs will lose network settings.",
 "fix_ipreset": "Reset IP stack (netsh int ip reset)", "fix_ipreset_confirm": "Reset the IP stack? A reboot is required.",
 "fix_restart_adapter": "Restart active adapter", "fix_restart_adapter_confirm": "Disable and enable the “{name}” adapter? Internet will drop for a few seconds.",
 "confirm_title": "Confirmation",
 "log_fix_start": "--- Fix: {fixkey} ---", "log_fix_done": "--- Done, code {code} ---",
 "log_no_output": "(no output)", "log_reboot": "IMPORTANT: reboot the computer for the changes to take effect.",
 "fix_done_hint": "Fix applied. Run diagnostics again.",
 "fix_running": "Applying a fix…",
 "log_speed_title": "=== Speed test ===", "log_speed_result": "Download speed: {mbps:.1f} Mbit/s ({mb:.1f} MB in {sec:.1f} s)",
 "log_speed_fail": "Could not measure speed: {err}", "speed_measuring": "Measuring speed…",
 "log_adapter_restart": "--- Restarting adapter: {name} ---",
 "adapter_warn_title": "Adapter", "adapter_warn_text": "Active adapter not found. Run diagnostics first.",
 "ping_monitor_started": "Ping monitor started (8.8.8.8).", "ping_monitor_stopped": "Ping monitor stopped.",
 "report_saved": "Report saved:\n{path}", "report_save_fail": "Could not save: {err}",
 "report_title": "Report", "report_date": "Date: {date}", "report_admin": "Administrator: {yes}",
 "report_log": "Log:", "yes_word": "yes", "no_word": "no",
 "interfaces_error": "Could not list interfaces.", "dns_auto_note": "DNS automatic",
 "adapter_count": "Adapters: {n}", "total_word": "TOTAL:",
 "fix_code_line": "[{name}] {dns} — code {code}",
 "devices_btn": "Network devices", "processes_btn": "Processes", "internet_processes_btn": "Internet processes",
 "tools_btn": "Network tools", "tools_title": "Network tools",
 "tool_dns": "DNS lookup", "tool_trace": "Traceroute", "tool_ports": "Port scanner", "tool_subnet": "Subnet calculator",
 "tool_bits": "Bit calculator", "tool_sntp": "Time (SNTP)", "tool_geo": "IP location", "tool_whois": "WHOIS / RDAP",
 "tool_adapters": "Adapters", "tool_wifi": "Wi-Fi networks", "tool_conn": "Connections", "tool_listen": "Listeners",
 "tool_neigh": "Neighbor table (ARP)", "tool_firewall": "Firewall", "tool_hosts": "Hosts file", "tool_wol": "Wake-on-LAN", "tool_mdns": "mDNS discovery",
 "tool_host": "Host / IP:", "tool_server": "Server (optional):", "tool_type": "Type:", "tool_run": "Run", "tool_running": "Working…",
 "tool_ports_label": "Ports:", "tool_profile": "Profile:", "tool_hops": "Max hops:", "tool_mac": "MAC:",
 "tool_value": "Value:", "tool_result": "Result", "tool_no_result": "Nothing yet. Enter a value and press Run.",
 "tool_hint_dns": "Example: example.com, server 8.8.8.8, type A / AAAA / MX / NS / TXT",
 "tool_hint_trace": "Example: 8.8.8.8 or example.com",
 "tool_hint_ports": "Hosts separated by space or comma. Ports: 80,443 or 8000-8010, or a profile.",
 "tool_hint_subnet": "Example: 192.168.1.0/24 or IP 192.168.1.10 and mask 255.255.255.0",
 "tool_hint_bits": "Example: 10 Mbit, 1 MB, 512 B, 100 Kbit",
 "tool_hint_sntp": "Server time check. Offset shows how much this PC clock differs.",
 "tool_hint_geo": "Enter an IP (empty = your public IP). Shows city, country, provider.",
 "tool_hint_whois": "Enter a domain or IP, e.g. example.com or 8.8.8.8",
 "tool_hint_wol": "MAC of the PC to wake, e.g. AA:BB:CC:DD:EE:FF (sends a magic packet)",
 "prof_common": "Common", "prof_web": "Web", "prof_mail": "Mail", "prof_file": "File sharing", "prof_remote": "Remote access", "prof_dns": "DNS",
 "col_host": "Host", "col_port": "Port", "col_service": "Service", "col_state": "State", "col_ms": "ms",
 "col_name": "Name", "col_status": "Status", "col_link": "Link speed", "col_ipv4": "IPv4", "col_gw": "Gateway", "col_dns": "DNS", "col_mac": "MAC",
 "col_ssid": "SSID", "col_bssid": "BSSID", "col_signal": "Signal", "col_channel": "Channel", "col_auth": "Security",
 "col_proto": "Proto", "col_local": "Local address", "col_remote": "Remote address", "col_pid": "PID",
 "col_network": "Network", "col_broadcast": "Broadcast", "col_mask": "Netmask", "col_prefix": "Prefix", "col_first": "First host", "col_last": "Last host", "col_hosts": "Hosts", "col_total": "Total addresses", "col_wildcard": "Wildcard",
 "col_input": "Input", "col_bits": "Bits", "col_bytes": "Bytes", "col_mbit": "Mbit", "col_mb": "MB",
 "tool_subnet_fmt": "Network: {network}\nBroadcast: {broadcast}\nNetmask: {netmask}  (/{prefix})\nFirst host: {first}\nLast host: {last}\nHosts: {hosts}  Total: {num}\nWildcard: {wildcard}",
 "tool_bits_fmt": "{inp} = {bits} bit = {bytes} B\n{kb} KB = {mb} MB = {gb} GB\n{kbit} Kbit/s = {mbit} Mbit/s = {gbit} Gbit/s",
 "tool_sntp_fmt": "Server: {server}\nStratum: {stratum}  Poll: {poll}  Mode: {mode}\nRound trip: {rtt} ms\nOffset: {offset} s (positive = server ahead)\nServer time (UTC): {st}\nThis PC time: {lt}",
 "tool_geo_fmt": "IP: {ip}\nCity: {city}, {region}\nCountry: {country}  ZIP: {zip}\nCoordinates: {lat}, {lon}\nProvider: {isp}\nASN: {asn}",
 "tool_ports_done": "Open/closed ports found: {n}. Filtered ports are not shown.",
 "tool_wifi_none": "No Wi-Fi adapter, or no networks found.",
 "tool_export": "Save result to file",
 "tool_saved": "Saved:\n{path}", "tool_save_fail": "Could not save: {err}",

 "dev_title": "Network devices", "dev_scan": "Scan network",
 "dev_role": "Role", "dev_ip": "IP address", "dev_mac": "MAC address",
 "dev_vendor": "Vendor", "dev_host": "Hostname", "dev_resp": "Response, ms",
 "dev_scanning": "Scanning the network… (about 10-20 seconds)",
 "dev_done": "Found devices: {n}. Subnet: {net}",
 "dev_no_subnet": "No active adapter with an IP address. Connect to the network first.",
 "dev_failed": "Scan failed: {err}",
 "role_router": "Router (gateway)", "role_self": "This PC", "role_device": "Device",
 "proc_title": "Processes", "proc_refresh": "Refresh", "proc_auto": "Auto-refresh (5 s)",
 "proc_sort_ram": "Sort by RAM", "proc_sort_cpu": "Sort by CPU",
 "proc_name": "Process", "proc_pid": "PID", "proc_importance": "Importance",
 "proc_cpu": "CPU, %", "proc_ram": "RAM, MB", "proc_disk": "Disk read/write, MB",
 "proc_conns": "Network conns.", "proc_path": "File path",
 "proc_loading": "Reading processes…", "proc_done": "Processes: {n}",
 "proc_failed": "Could not read processes: {err}",
 "imp_critical": "Critical — do not end", "imp_system": "Windows system",
 "imp_program": "Program", "imp_unknown": "Unknown",
 "proc_selected_none": "Select a row to see details here.",
 "session_stats": "Session: {elapsed} · lost {lost} samples ({pct}%) · longest outage {outage} · best {best} {unit} · worst {worst} {unit}",
 "session_empty": "Session: no data yet",
 "alert_lost": "ALERT: internet lost (8.8.8.8 does not answer)",
 "alert_back": "Internet is back (ping {v} ms)",
 "alert_spike": "ALERT: ping jumped to {v} ms (was about {avg} ms)",
 "alert_calmed": "Ping is back to normal ({v} ms)",
 "inet_title": "Internet processes", "inet_refresh": "Refresh", "inet_auto": "Auto-refresh (5 s)",
 "inet_loading": "Reading internet processes…",
 "inet_done": "Processes with internet: {n}",
 "inet_failed": "Could not read: {err}", "inet_none": "No processes use the internet now.",
 "inet_name": "Process", "inet_pid": "PID", "inet_verdict": "Verdict",
 "inet_conns": "Connections", "inet_external": "External", "inet_listen": "Listening",
 "inet_rx": "Download, KB/s", "inet_tx": "Upload, KB/s", "inet_ram": "RAM, MB",
 "inet_cpu": "CPU, %", "inet_path": "File path",
 "inet_detail_none": "Select a row to see details here.",
 "inet_detail": "Connections: total {total}, external {ext}, listening {listen}; download {rx} KB/s, upload {tx} KB/s; RAM {ram} MB, CPU {cpu}%; path: {path}",
 "verdict_ok": "OK — normal", "verdict_watch": "Watch", "verdict_danger": "DANGEROUS",
 "verdict_note_ok": "Known Windows or program file. Risk is low.",
 "verdict_note_watch": "Check the file yourself. Program is not sure it is safe.",
 "verdict_note_danger": "Unknown file outside the normal folders, or a lot of traffic. Check it, and do not trust it.",
},

"ru": {
 "app_title": "Диагностика интернета", "run_diagnostics": "▶  Запустить диагностику",
 "speed_test": "Скорость интернета", "ping_monitor_start": "Пуск мониторинга ping",
 "ping_monitor_stop": "Стоп мониторинга ping", "save_report": "Сохранить отчёт",
 "admin_yes": "Права администратора: есть", "admin_no": "Права администратора: нет (часть исправлений недоступна)",
 "relaunch_admin": "Перезапустить от администратора", "language": "Язык", "theme": "Тема",
 "theme_light": "Светлая", "theme_dark": "Тёмная", "theme_ocean": "Океан", "theme_forest": "Лес", "theme_sunset": "Закат",
 "results": "Результаты проверки", "status_col": "Состояние", "detail_col": "Проверка / подробности",
 "fixes": "Исправление проблем", "log_title": "Журнал", "chart_title": "График скорости",
 "chart_download": "Скорость загрузки", "chart_ping": "Ping (задержка)",
 "chart_current": "Сейчас: {v:.1f} {unit}", "chart_avg": "Среднее: {v:.1f} {unit}", "chart_max": "Макс.: {v:.1f} {unit}",
 "chart_no_data": "Данных пока нет. Запустите замер скорости или мониторинг ping.",
 "unit_mbps": "Мбит/с", "unit_ms": "мс",
 "ready_hint": "Готово. Нажмите «Запустить диагностику».",
 "diag_started": "=== Диагностика запущена ===", "diag_done": "=== Диагностика завершена ===",
 "diag_running": "Идёт диагностика…", "all_ok": "Всё в порядке: проблем не найдено.",
 "issues_found": "Найдено замечаний: {n}. Подробнее — в результатах и кнопках исправления ниже.",
 "progress_adapters": "Получаю сведения о сетевых адаптерах…", "progress_gateway": "Проверяю шлюз {host}…",
 "progress_dns": "Проверяю разрешение имён (DNS)…", "progress_internet": "Проверяю доступность внешних серверов (ping)…",
 "progress_http": "Проверяю HTTP/HTTPS соединение…", "progress_public": "Узнаю внешний IP-адрес…",
 "check_adapters": "Сетевые адаптеры", "adapters_not_found": "Адаптеры не найдены.",
 "no_adapter_ip": "Нет адаптера с IP-адресом. Проверьте кабель / Wi-Fi.",
 "apipa_only": "{name}: только адрес 169.254.x.x — DHCP не выдал IP. Попробуйте «Обновить IP-адрес».",
 "adapter_ok": "{name}: {ips}",
 "gateway_name": "Шлюз ({host})", "default_gateway": "Шлюз по умолчанию",
 "gateway_not_set": "Не указан. Если IP выдан вручную — это нормально.",
 "gateway_no_response": "Шлюз не отвечает. Проблема между ПК и роутером (Wi-Fi/кабель).",
 "packet_loss": "Потери пакетов: {detail}",
 "ping_detail": "среднее {avg} мс (мин {min}, макс {max}), потери {lost}%, получено {recv}/{sent}",
 "dns_name": "Разрешение имён (DNS)", "dns_ok": "www.google.com → {ip} ({ms:.0f} мс)",
 "dns_fail": "Имена не разрешаются. Попробуйте «Очистить кэш DNS» или сменить DNS на 8.8.8.8.",
 "internet_name": "Интернет (ping 8.8.8.8)", "internet_loss": "Есть потери: {detail}",
 "internet_no_ping": "Сервер не отвечает на ping (может блокироваться). Проверяю HTTP ниже.",
 "http_name": "HTTP/HTTPS (Google)", "http_ok": "Ответ {code} за {ms:.0f} мс",
 "http_unexpected": "Неожиданный ответ: {code}",
 "http_fail": "Нет ответа. Интернет недоступен или заблокирован порт 443.",
 "public_ip_name": "Внешний IP-адрес", "public_ip_fail": "Не удалось определить (сервис недоступен).",
 "dns_servers_name": "DNS-серверы адаптера", "dns_strange": "Странный DNS: {list}",
 "status_ok": "● OK", "status_warn": "▲ Внимание", "status_fail": "✕ ОШИБКА",
 "internal_error": "Внутренняя ошибка: {err}",
 "fix_flushdns": "Очистить кэш DNS", "fix_flushdns_confirm": "Очистить кэш DNS Windows? Соединение не разорвётся.",
 "fix_renew": "Обновить IP-адрес (release/renew)", "fix_renew_confirm": "Освободить и заново получить IP-адрес? Связь с сетью прервётся на несколько секунд.",
 "fix_proxy": "Сбросить настройки прокси", "fix_proxy_confirm": "Сбросить системные настройки прокси (WinHTTP)?",
 "fix_dns_google": "Сменить DNS на 8.8.8.8 / 1.1.1.1", "fix_dns_google_confirm": "Установить DNS 8.8.8.8 и 1.1.1.1 на всех интерфейсах?",
 "fix_dns_dhcp": "Вернуть DNS автоматически (DHCP)", "fix_dns_dhcp_confirm": "Вернуть автоматическое получение DNS на всех интерфейсах?",
 "fix_winsock": "Сбросить Winsock", "fix_winsock_confirm": "Сбросить сетевой стек Winsock? Потребуется перезагрузка, часть программ потеряет сетевые настройки.",
 "fix_ipreset": "Сбросить стек IP (netsh int ip reset)", "fix_ipreset_confirm": "Сбросить стек IP? Потребуется перезагрузка.",
 "fix_restart_adapter": "Перезапустить активный адаптер", "fix_restart_adapter_confirm": "Отключить и включить адаптер «{name}»? Интернет прервётся на несколько секунд.",
 "confirm_title": "Подтверждение",
 "log_fix_start": "--- Исправление: {fixkey} ---", "log_fix_done": "--- Завершено, код {code} ---",
 "log_no_output": "(нет вывода)", "log_reboot": "ВАЖНО: перезагрузите компьютер, чтобы изменения вступили в силу.",
 "fix_done_hint": "Исправление выполнено. Рекомендуется повторно запустить диагностику.",
 "fix_running": "Выполняется исправление…",
 "log_speed_title": "=== Замер скорости ===", "log_speed_result": "Скорость загрузки: {mbps:.1f} Мбит/с ({mb:.1f} МБ за {sec:.1f} с)",
 "log_speed_fail": "Не удалось замерить скорость: {err}", "speed_measuring": "Замеряю скорость…",
 "log_adapter_restart": "--- Перезапуск адаптера: {name} ---",
 "adapter_warn_title": "Адаптер", "adapter_warn_text": "Активный адаптер не найден. Сначала запустите диагностику.",
 "ping_monitor_started": "Мониторинг ping запущен (8.8.8.8).", "ping_monitor_stopped": "Мониторинг ping остановлен.",
 "report_saved": "Отчёт сохранён:\n{path}", "report_save_fail": "Не удалось сохранить: {err}",
 "report_title": "Отчёт", "report_date": "Дата: {date}", "report_admin": "Администратор: {yes}",
 "report_log": "Журнал:", "yes_word": "да", "no_word": "нет",
 "interfaces_error": "Не удалось получить список интерфейсов.", "dns_auto_note": "DNS автоматически",
 "adapter_count": "Адаптеров: {n}", "total_word": "ИТОГО:",
 "fix_code_line": "[{name}] {dns} — код {code}",
 "devices_btn": "Устройства сети", "processes_btn": "Процессы", "internet_processes_btn": "Интернет-процессы",
 "tools_btn": "Сетевые инструменты", "tools_title": "Сетевые инструменты",
 "tool_dns": "Проверка DNS", "tool_trace": "Трассировка", "tool_ports": "Сканер портов", "tool_subnet": "Калькулятор подсети",
 "tool_bits": "Калькулятор бит", "tool_sntp": "Время (SNTP)", "tool_geo": "Место IP", "tool_whois": "WHOIS / RDAP",
 "tool_adapters": "Адаптеры", "tool_wifi": "Сети Wi-Fi", "tool_conn": "Соединения", "tool_listen": "Слушающие порты",
 "tool_neigh": "Таблица соседей (ARP)", "tool_firewall": "Файрвол", "tool_hosts": "Файл hosts", "tool_wol": "Включение по сети", "tool_mdns": "Поиск mDNS",
 "tool_host": "Хост / IP:", "tool_server": "Сервер (необязательно):", "tool_type": "Тип:", "tool_run": "Выполнить", "tool_running": "Работаю…",
 "tool_ports_label": "Порты:", "tool_profile": "Профиль:", "tool_hops": "Макс. hops:", "tool_mac": "MAC:",
 "tool_value": "Значение:", "tool_result": "Результат", "tool_no_result": "Пока пусто. Введите значение и нажмите «Выполнить».",
 "tool_hint_dns": "Пример: example.com, сервер 8.8.8.8, тип A / AAAA / MX / NS / TXT",
 "tool_hint_trace": "Пример: 8.8.8.8 или example.com",
 "tool_hint_ports": "Хосты через пробел или запятую. Порты: 80,443 или 8000-8010, или готовый профиль.",
 "tool_hint_subnet": "Пример: 192.168.1.0/24 или IP 192.168.1.10 и маска 255.255.255.0",
 "tool_hint_bits": "Пример: 10 Mbit, 1 MB, 512 B, 100 Kbit",
 "tool_hint_sntp": "Проверка времени сервера. Смещение показывает, на сколько расходятся часы этого ПК.",
 "tool_hint_geo": "Введите IP (пусто = ваш публичный IP). Покажет город, страну, провайдера.",
 "tool_hint_whois": "Введите домен или IP, например example.com или 8.8.8.8",
 "tool_hint_wol": "MAC компьютера для включения, например AA:BB:CC:DD:EE:FF (отправляет магический пакет)",
 "prof_common": "Обычные", "prof_web": "Веб", "prof_mail": "Почта", "prof_file": "Файлы", "prof_remote": "Удалённый доступ", "prof_dns": "DNS",
 "col_host": "Хост", "col_port": "Порт", "col_service": "Служба", "col_state": "Состояние", "col_ms": "мс",
 "col_name": "Имя", "col_status": "Состояние", "col_link": "Скорость канала", "col_ipv4": "IPv4", "col_gw": "Шлюз", "col_dns": "DNS", "col_mac": "MAC",
 "col_ssid": "SSID", "col_bssid": "BSSID", "col_signal": "Сигнал", "col_channel": "Канал", "col_auth": "Защита",
 "col_proto": "Протокол", "col_local": "Локальный адрес", "col_remote": "Удалённый адрес", "col_pid": "PID",
 "col_network": "Сеть", "col_broadcast": "Широковещание", "col_mask": "Маска", "col_prefix": "Префикс", "col_first": "Первый хост", "col_last": "Последний хост", "col_hosts": "Хостов", "col_total": "Всего адресов", "col_wildcard": "Инверсная маска",
 "col_input": "Ввод", "col_bits": "Бит", "col_bytes": "Байт", "col_mbit": "Мбит", "col_mb": "МБ",
 "tool_subnet_fmt": "Сеть: {network}\nШироковещание: {broadcast}\nМаска: {netmask}  (/{prefix})\nПервый хост: {first}\nПоследний хост: {last}\nХостов: {hosts}  Всего: {num}\nИнверсная маска: {wildcard}",
 "tool_bits_fmt": "{inp} = {bits} бит = {bytes} Б\n{kb} КБ = {mb} МБ = {gb} ГБ\n{kbit} Кбит/с = {mbit} Мбит/с = {gbit} Гбит/с",
 "tool_sntp_fmt": "Сервер: {server}\nСтратум: {stratum}  Poll: {poll}  Режим: {mode}\nОбратная дорога: {rtt} мс\nСмещение: {offset} с (плюс = сервер впереди)\nВремя сервера (UTC): {st}\nВремя этого ПК: {lt}",
 "tool_geo_fmt": "IP: {ip}\nГород: {city}, {region}\nСтрана: {country}  Индекс: {zip}\nКоординаты: {lat}, {lon}\nПровайдер: {isp}\nASN: {asn}",
 "tool_ports_done": "Найдено открытых/закрытых портов: {n}. Отфильтрованные не показываю.",
 "tool_wifi_none": "Нет Wi-Fi адаптера или сети не найдены.",
 "tool_export": "Сохранить результат в файл",
 "tool_saved": "Сохранено:\n{path}", "tool_save_fail": "Не удалось сохранить: {err}",

 "dev_title": "Устройства сети", "dev_scan": "Сканировать сеть",
 "dev_role": "Роль", "dev_ip": "IP-адрес", "dev_mac": "MAC-адрес",
 "dev_vendor": "Производитель", "dev_host": "Имя хоста", "dev_resp": "Ответ, мс",
 "dev_scanning": "Сканирую сеть… (примерно 10–20 секунд)",
 "dev_done": "Найдено устройств: {n}. Подсеть: {net}",
 "dev_no_subnet": "Нет активного адаптера с IP-адресом. Сначала подключитесь к сети.",
 "dev_failed": "Ошибка сканирования: {err}",
 "role_router": "Роутер (шлюз)", "role_self": "Этот ПК", "role_device": "Устройство",
 "proc_title": "Процессы", "proc_refresh": "Обновить", "proc_auto": "Автообновление (5 с)",
 "proc_sort_ram": "Сортировать по ОЗУ", "proc_sort_cpu": "Сортировать по CPU",
 "proc_name": "Процесс", "proc_pid": "PID", "proc_importance": "Важность",
 "proc_cpu": "CPU, %", "proc_ram": "ОЗУ, МБ", "proc_disk": "Диск чтение/запись, МБ",
 "proc_conns": "Сетев. соед.", "proc_path": "Путь к файлу",
 "proc_loading": "Читаю процессы…", "proc_done": "Процессов: {n}",
 "proc_failed": "Не удалось прочитать процессы: {err}",
 "imp_critical": "Критический — не завершать", "imp_system": "Системный Windows",
 "imp_program": "Программа", "imp_unknown": "Неизвестно",
 "proc_selected_none": "Выберите строку, чтобы увидеть подробности здесь.",
 "session_stats": "Сессия: {elapsed} · потеряно {lost} проб ({pct}%) · самая длинная авария {outage} · лучший {best} {unit} · худший {worst} {unit}",
 "session_empty": "Сессия: данных пока нет",
 "alert_lost": "ВНИМАНИЕ: интернет пропал (8.8.8.8 не отвечает)",
 "alert_back": "Интернет вернулся (ping {v} мс)",
 "alert_spike": "ВНИМАНИЕ: ping подскочил до {v} мс (был около {avg} мс)",
 "alert_calmed": "Ping снова в норме ({v} мс)",
 "inet_title": "Интернет-процессы", "inet_refresh": "Обновить", "inet_auto": "Автообновление (5 с)",
 "inet_loading": "Читаю интернет-процессы…",
 "inet_done": "Процессов с интернетом: {n}",
 "inet_failed": "Не удалось прочитать: {err}", "inet_none": "Сейчас интернет никто не использует.",
 "inet_name": "Процесс", "inet_pid": "PID", "inet_verdict": "Оценка",
 "inet_conns": "Соединения", "inet_external": "Внешние", "inet_listen": "Слушают порт",
 "inet_rx": "Скачивание, КБ/с", "inet_tx": "Отправка, КБ/с", "inet_ram": "ОЗУ, МБ",
 "inet_cpu": "CPU, %", "inet_path": "Путь к файлу",
 "inet_detail_none": "Выберите строку, чтобы увидеть подробности здесь.",
 "inet_detail": "Соединения: всего {total}, внешние {ext}, слушают порт {listen}; скачивание {rx} КБ/с, отправка {tx} КБ/с; ОЗУ {ram} МБ, CPU {cpu}%; путь: {path}",
 "verdict_ok": "Хорошо — нормально", "verdict_watch": "Внимание",
 "verdict_danger": "ОПАСНО",
 "verdict_note_ok": "Известный файл Windows или программы. Риск низкий.",
 "verdict_note_watch": "Проверьте файл сами. Программа не уверена, что он безопасен.",
 "verdict_note_danger": "Неизвестный файл вне обычных папок или очень большой трафик. Проверьте его и не доверяйте ему.",
},

"es": {
 "app_title": "Diagnóstico de Internet", "run_diagnostics": "▶  Ejecutar diagnóstico",
 "speed_test": "Velocidad de Internet", "ping_monitor_start": "Iniciar monitor de ping",
 "ping_monitor_stop": "Detener monitor de ping", "save_report": "Guardar informe",
 "admin_yes": "Administrador: sí", "admin_no": "Administrador: no (algunas correcciones no están disponibles)",
 "relaunch_admin": "Reiniciar como administrador", "language": "Idioma", "theme": "Tema",
 "theme_light": "Claro", "theme_dark": "Oscuro", "theme_ocean": "Océano", "theme_forest": "Bosque", "theme_sunset": "Atardecer",
 "results": "Resultados", "status_col": "Estado", "detail_col": "Comprobación / detalles",
 "fixes": "Corregir problemas", "log_title": "Registro", "chart_title": "Gráfico de velocidad",
 "chart_download": "Velocidad de descarga", "chart_ping": "Ping (latencia)",
 "chart_current": "Ahora: {v:.1f} {unit}", "chart_avg": "Media: {v:.1f} {unit}", "chart_max": "Máx.: {v:.1f} {unit}",
 "chart_no_data": "Sin datos aún. Ejecute una prueba de velocidad o el monitor de ping.",
 "unit_mbps": "Mbit/s", "unit_ms": "ms",
 "ready_hint": "Listo. Haga clic en «Ejecutar diagnóstico».",
 "diag_started": "=== Diagnóstico iniciado ===", "diag_done": "=== Diagnóstico terminado ===",
 "diag_running": "Diagnóstico en curso…", "all_ok": "Todo bien: no se encontraron problemas.",
 "issues_found": "Problemas encontrados: {n}. Vea los resultados y los botones de corrección abajo.",
 "progress_adapters": "Obteniendo adaptadores de red…", "progress_gateway": "Comprobando puerta de enlace {host}…",
 "progress_dns": "Comprobando resolución DNS…", "progress_internet": "Comprobando servidores externos (ping)…",
 "progress_http": "Comprobando HTTP/HTTPS…", "progress_public": "Obteniendo IP pública…",
 "check_adapters": "Adaptadores de red", "adapters_not_found": "No se encontraron adaptadores.",
 "no_adapter_ip": "Sin adaptador con IP. Revise el cable / Wi-Fi.",
 "apipa_only": "{name}: solo dirección 169.254.x.x — DHCP no asignó IP. Pruebe «Renovar IP».",
 "adapter_ok": "{name}: {ips}",
 "gateway_name": "Puerta de enlace ({host})", "default_gateway": "Puerta de enlace predeterminada",
 "gateway_not_set": "No definida. Es normal si la IP es manual.",
 "gateway_no_response": "La puerta de enlace no responde. Problema entre el PC y el router (Wi-Fi/cable).",
 "packet_loss": "Pérdida de paquetes: {detail}",
 "ping_detail": "media {avg} ms (mín {min}, máx {max}), pérdida {lost}%, recibido {recv}/{sent}",
 "dns_name": "Resolución DNS", "dns_ok": "www.google.com → {ip} ({ms:.0f} ms)",
 "dns_fail": "Los nombres no se resuelven. Pruebe «Vaciar caché DNS» o cambie el DNS a 8.8.8.8.",
 "internet_name": "Internet (ping 8.8.8.8)", "internet_loss": "Hay pérdida: {detail}",
 "internet_no_ping": "El servidor no responde al ping (puede estar bloqueado). Comprobando HTTP abajo.",
 "http_name": "HTTP/HTTPS (Google)", "http_ok": "Respuesta {code} en {ms:.0f} ms",
 "http_unexpected": "Respuesta inesperada: {code}",
 "http_fail": "Sin respuesta. Internet no disponible o puerto 443 bloqueado.",
 "public_ip_name": "IP pública", "public_ip_fail": "No se pudo detectar (servicio no disponible).",
 "dns_servers_name": "DNS del adaptador", "dns_strange": "DNS extraño: {list}",
 "status_ok": "● OK", "status_warn": "▲ Aviso", "status_fail": "✕ ERROR",
 "internal_error": "Error interno: {err}",
 "fix_flushdns": "Vaciar caché DNS", "fix_flushdns_confirm": "¿Vaciar la caché DNS de Windows? La conexión seguirá activa.",
 "fix_renew": "Renovar IP (release/renew)", "fix_renew_confirm": "¿Liberar y renovar la IP? La conexión se cortará unos segundos.",
 "fix_proxy": "Restablecer proxy", "fix_proxy_confirm": "¿Restablecer el proxy del sistema (WinHTTP)?",
 "fix_dns_google": "DNS a 8.8.8.8 / 1.1.1.1", "fix_dns_google_confirm": "¿Definir DNS 8.8.8.8 y 1.1.1.1 en todas las interfaces?",
 "fix_dns_dhcp": "DNS automático (DHCP)", "fix_dns_dhcp_confirm": "¿Volver al DNS automático en todas las interfaces?",
 "fix_winsock": "Restablecer Winsock", "fix_winsock_confirm": "¿Restablecer Winsock? Requiere reinicio; algunos programas perderán ajustes de red.",
 "fix_ipreset": "Restablecer pila IP", "fix_ipreset_confirm": "¿Restablecer la pila IP? Requiere reinicio.",
 "fix_restart_adapter": "Reiniciar adaptador activo", "fix_restart_adapter_confirm": "¿Desactivar y activar el adaptador «{name}»? Internet se cortará unos segundos.",
 "confirm_title": "Confirmación",
 "log_fix_start": "--- Corrección: {fixkey} ---", "log_fix_done": "--- Terminado, código {code} ---",
 "log_no_output": "(sin salida)", "log_reboot": "IMPORTANTE: reinicie el equipo para aplicar los cambios.",
 "fix_done_hint": "Corrección aplicada. Vuelva a ejecutar el diagnóstico.",
 "fix_running": "Aplicando corrección…",
 "log_speed_title": "=== Prueba de velocidad ===", "log_speed_result": "Velocidad de descarga: {mbps:.1f} Mbit/s ({mb:.1f} MB en {sec:.1f} s)",
 "log_speed_fail": "No se pudo medir: {err}", "speed_measuring": "Midiendo velocidad…",
 "log_adapter_restart": "--- Reiniciando adaptador: {name} ---",
 "adapter_warn_title": "Adaptador", "adapter_warn_text": "Adaptador activo no encontrado. Ejecute primero el diagnóstico.",
 "ping_monitor_started": "Monitor de ping iniciado (8.8.8.8).", "ping_monitor_stopped": "Monitor de ping detenido.",
 "report_saved": "Informe guardado:\n{path}", "report_save_fail": "No se pudo guardar: {err}",
 "report_title": "Informe", "report_date": "Fecha: {date}", "report_admin": "Administrador: {yes}",
 "report_log": "Registro:", "yes_word": "sí", "no_word": "no",
 "interfaces_error": "No se pudieron listar las interfaces.", "dns_auto_note": "DNS automático",
 "adapter_count": "Adaptadores: {n}", "total_word": "TOTAL:",
 "fix_code_line": "[{name}] {dns} — código {code}",
},
"pt": {
 "app_title": "Diagnóstico de Internet", "run_diagnostics": "▶  Executar diagnóstico",
 "speed_test": "Velocidade da Internet", "ping_monitor_start": "Iniciar monitor de ping",
 "ping_monitor_stop": "Parar monitor de ping", "save_report": "Salvar relatório",
 "admin_yes": "Administrador: sim", "admin_no": "Administrador: não (algumas correções indisponíveis)",
 "relaunch_admin": "Reiniciar como administrador", "language": "Idioma", "theme": "Tema",
 "theme_light": "Claro", "theme_dark": "Escuro", "theme_ocean": "Oceano", "theme_forest": "Floresta", "theme_sunset": "Pôr do sol",
 "results": "Resultados", "status_col": "Estado", "detail_col": "Verificação / detalhes",
 "fixes": "Corrigir problemas", "log_title": "Log", "chart_title": "Gráfico de velocidade",
 "chart_download": "Velocidade de download", "chart_ping": "Ping (latência)",
 "chart_current": "Agora: {v:.1f} {unit}", "chart_avg": "Média: {v:.1f} {unit}", "chart_max": "Máx.: {v:.1f} {unit}",
 "chart_no_data": "Sem dados ainda. Execute um teste de velocidade ou o monitor de ping.",
 "unit_mbps": "Mbit/s", "unit_ms": "ms",
 "ready_hint": "Pronto. Clique em «Executar diagnóstico».",
 "diag_started": "=== Diagnóstico iniciado ===", "diag_done": "=== Diagnóstico concluído ===",
 "diag_running": "Diagnóstico em andamento…", "all_ok": "Tudo bem: nenhum problema encontrado.",
 "issues_found": "Problemas encontrados: {n}. Veja os resultados e os botões de correção abaixo.",
 "progress_adapters": "Obtendo adaptadores de rede…", "progress_gateway": "Verificando gateway {host}…",
 "progress_dns": "Verificando resolução DNS…", "progress_internet": "Verificando servidores externos (ping)…",
 "progress_http": "Verificando HTTP/HTTPS…", "progress_public": "Obtendo IP público…",
 "check_adapters": "Adaptadores de rede", "adapters_not_found": "Nenhum adaptador encontrado.",
 "no_adapter_ip": "Sem adaptador com IP. Verifique o cabo / Wi-Fi.",
 "apipa_only": "{name}: apenas endereço 169.254.x.x — o DHCP não atribuiu IP. Tente «Renovar IP».",
 "adapter_ok": "{name}: {ips}",
 "gateway_name": "Gateway ({host})", "default_gateway": "Gateway padrão",
 "gateway_not_set": "Não definido. É normal se o IP for manual.",
 "gateway_no_response": "O gateway não responde. Problema entre o PC e o roteador (Wi-Fi/cabo).",
 "packet_loss": "Perda de pacotes: {detail}",
 "ping_detail": "média {avg} ms (mín {min}, máx {max}), perda {lost}%, recebido {recv}/{sent}",
 "dns_name": "Resolução DNS", "dns_ok": "www.google.com → {ip} ({ms:.0f} ms)",
 "dns_fail": "Os nomes não resolvem. Tente «Limpar cache DNS» ou mude o DNS para 8.8.8.8.",
 "internet_name": "Internet (ping 8.8.8.8)", "internet_loss": "Há perda: {detail}",
 "internet_no_ping": "O servidor não responde ao ping (pode estar bloqueado). Verificando HTTP abaixo.",
 "http_name": "HTTP/HTTPS (Google)", "http_ok": "Resposta {code} em {ms:.0f} ms",
 "http_unexpected": "Resposta inesperada: {code}",
 "http_fail": "Sem resposta. Internet indisponível ou porta 443 bloqueada.",
 "public_ip_name": "IP público", "public_ip_fail": "Não foi possível detectar (serviço indisponível).",
 "dns_servers_name": "DNS do adaptador", "dns_strange": "DNS estranho: {list}",
 "status_ok": "● OK", "status_warn": "▲ Aviso", "status_fail": "✕ ERRO",
 "internal_error": "Erro interno: {err}",
 "fix_flushdns": "Limpar cache DNS", "fix_flushdns_confirm": "Limpar o cache DNS do Windows? A conexão continuará.",
 "fix_renew": "Renovar IP (release/renew)", "fix_renew_confirm": "Liberar e renovar o IP? A conexão cairá por alguns segundos.",
 "fix_proxy": "Redefinir proxy", "fix_proxy_confirm": "Redefinir o proxy do sistema (WinHTTP)?",
 "fix_dns_google": "DNS para 8.8.8.8 / 1.1.1.1", "fix_dns_google_confirm": "Definir DNS 8.8.8.8 e 1.1.1.1 em todas as interfaces?",
 "fix_dns_dhcp": "DNS automático (DHCP)", "fix_dns_dhcp_confirm": "Voltar ao DNS automático em todas as interfaces?",
 "fix_winsock": "Redefinir Winsock", "fix_winsock_confirm": "Redefinir a pilha Winsock? Requer reinicialização; alguns programas perderão ajustes de rede.",
 "fix_ipreset": "Redefinir pilha IP", "fix_ipreset_confirm": "Redefinir a pilha IP? Requer reinicialização.",
 "fix_restart_adapter": "Reiniciar adaptador ativo", "fix_restart_adapter_confirm": "Desativar e ativar o adaptador «{name}»? A Internet cairá por alguns segundos.",
 "confirm_title": "Confirmação",
 "log_fix_start": "--- Correção: {fixkey} ---", "log_fix_done": "--- Concluído, código {code} ---",
 "log_no_output": "(sem saída)", "log_reboot": "IMPORTANTE: reinicie o computador para aplicar as alterações.",
 "fix_done_hint": "Correção aplicada. Execute o diagnóstico novamente.",
 "fix_running": "Aplicando correção…",
 "log_speed_title": "=== Teste de velocidade ===", "log_speed_result": "Velocidade de download: {mbps:.1f} Mbit/s ({mb:.1f} MB em {sec:.1f} s)",
 "log_speed_fail": "Não foi possível medir: {err}", "speed_measuring": "Medindo velocidade…",
 "log_adapter_restart": "--- Reiniciando adaptador: {name} ---",
 "adapter_warn_title": "Adaptador", "adapter_warn_text": "Adaptador ativo não encontrado. Execute o diagnóstico primeiro.",
 "ping_monitor_started": "Monitor de ping iniciado (8.8.8.8).", "ping_monitor_stopped": "Monitor de ping parado.",
 "report_saved": "Relatório salvo:\n{path}", "report_save_fail": "Não foi possível salvar: {err}",
 "report_title": "Relatório", "report_date": "Data: {date}", "report_admin": "Administrador: {yes}",
 "report_log": "Log:", "yes_word": "sim", "no_word": "não",
 "interfaces_error": "Não foi possível listar as interfaces.", "dns_auto_note": "DNS automático",
 "adapter_count": "Adaptadores: {n}", "total_word": "TOTAL:",
 "fix_code_line": "[{name}] {dns} — código {code}",
},
"de": {
 "app_title": "Internetdiagnose", "run_diagnostics": "▶  Diagnose starten",
 "speed_test": "Internetgeschwindigkeit", "ping_monitor_start": "Ping-Monitor starten",
 "ping_monitor_stop": "Ping-Monitor stoppen", "save_report": "Bericht speichern",
 "admin_yes": "Administrator: ja", "admin_no": "Administrator: nein (einige Reparaturen nicht verfügbar)",
 "relaunch_admin": "Als Administrator neu starten", "language": "Sprache", "theme": "Design",
 "theme_light": "Hell", "theme_dark": "Dunkel", "theme_ocean": "Ozean", "theme_forest": "Wald", "theme_sunset": "Sonnenuntergang",
 "results": "Ergebnisse", "status_col": "Status", "detail_col": "Prüfung / Details",
 "fixes": "Probleme beheben", "log_title": "Protokoll", "chart_title": "Geschwindigkeitsdiagramm",
 "chart_download": "Downloadgeschwindigkeit", "chart_ping": "Ping (Latenz)",
 "chart_current": "Aktuell: {v:.1f} {unit}", "chart_avg": "Mittel: {v:.1f} {unit}", "chart_max": "Max.: {v:.1f} {unit}",
 "chart_no_data": "Noch keine Daten. Starten Sie einen Geschwindigkeitstest oder den Ping-Monitor.",
 "unit_mbps": "MBit/s", "unit_ms": "ms",
 "ready_hint": "Bereit. Klicken Sie auf „Diagnose starten“.",
 "diag_started": "=== Diagnose gestartet ===", "diag_done": "=== Diagnose abgeschlossen ===",
 "diag_running": "Diagnose läuft…", "all_ok": "Alles in Ordnung: keine Probleme gefunden.",
 "issues_found": "Probleme gefunden: {n}. Siehe Ergebnisse und Reparaturschaltflächen unten.",
 "progress_adapters": "Netzwerkadapter werden gelesen…", "progress_gateway": "Gateway {host} wird geprüft…",
 "progress_dns": "Namensauflösung (DNS) wird geprüft…", "progress_internet": "Externe Server werden geprüft (Ping)…",
 "progress_http": "HTTP/HTTPS wird geprüft…", "progress_public": "Öffentliche IP wird ermittelt…",
 "check_adapters": "Netzwerkadapter", "adapters_not_found": "Keine Adapter gefunden.",
 "no_adapter_ip": "Kein Adapter mit IP-Adresse. Prüfen Sie Kabel / WLAN.",
 "apipa_only": "{name}: nur 169.254.x.x — DHCP hat keine IP vergeben. Versuchen Sie „IP erneuern“.",
 "adapter_ok": "{name}: {ips}",
 "gateway_name": "Gateway ({host})", "default_gateway": "Standardgateway",
 "gateway_not_set": "Nicht gesetzt. Normal bei manueller IP.",
 "gateway_no_response": "Gateway antwortet nicht. Problem zwischen PC und Router (WLAN/Kabel).",
 "packet_loss": "Paketverlust: {detail}",
 "ping_detail": "Mittel {avg} ms (Min. {min}, Max. {max}), Verlust {lost}%, empfangen {recv}/{sent}",
 "dns_name": "Namensauflösung (DNS)", "dns_ok": "www.google.com → {ip} ({ms:.0f} ms)",
 "dns_fail": "Namen werden nicht aufgelöst. Versuchen Sie „DNS-Cache leeren“ oder DNS 8.8.8.8.",
 "internet_name": "Internet (Ping 8.8.8.8)", "internet_loss": "Es gibt Verlust: {detail}",
 "internet_no_ping": "Server antwortet nicht auf Ping (evtl. blockiert). HTTP wird unten geprüft.",
 "http_name": "HTTP/HTTPS (Google)", "http_ok": "Antwort {code} in {ms:.0f} ms",
 "http_unexpected": "Unerwartete Antwort: {code}",
 "http_fail": "Keine Antwort. Internet nicht verfügbar oder Port 443 blockiert.",
 "public_ip_name": "Öffentliche IP-Adresse", "public_ip_fail": "Konnte nicht ermittelt werden (Dienst nicht verfügbar).",
 "dns_servers_name": "DNS-Server des Adapters", "dns_strange": "Ungewöhnliches DNS: {list}",
 "status_ok": "● OK", "status_warn": "▲ Warnung", "status_fail": "✕ FEHLER",
 "internal_error": "Interner Fehler: {err}",
 "fix_flushdns": "DNS-Cache leeren", "fix_flushdns_confirm": "Windows-DNS-Cache leeren? Die Verbindung bleibt bestehen.",
 "fix_renew": "IP erneuern (release/renew)", "fix_renew_confirm": "IP freigeben und erneuern? Die Verbindung wird kurz getrennt.",
 "fix_proxy": "Proxy zurücksetzen", "fix_proxy_confirm": "Systemproxy (WinHTTP) zurücksetzen?",
 "fix_dns_google": "DNS auf 8.8.8.8 / 1.1.1.1 setzen", "fix_dns_google_confirm": "DNS 8.8.8.8 und 1.1.1.1 auf allen Schnittstellen setzen?",
 "fix_dns_dhcp": "DNS automatisch (DHCP)", "fix_dns_dhcp_confirm": "Auf automatisches DNS auf allen Schnittstellen zurücksetzen?",
 "fix_winsock": "Winsock zurücksetzen", "fix_winsock_confirm": "Winsock zurücksetzen? Neustart nötig; manche Programme verlieren Netzwerkeinstellungen.",
 "fix_ipreset": "IP-Stapel zurücksetzen", "fix_ipreset_confirm": "IP-Stapel zurücksetzen? Neustart nötig.",
 "fix_restart_adapter": "Aktiven Adapter neu starten", "fix_restart_adapter_confirm": "Adapter „{name}“ aus- und wieder einschalten? Internet wird kurz getrennt.",
 "confirm_title": "Bestätigung",
 "log_fix_start": "--- Reparatur: {fixkey} ---", "log_fix_done": "--- Fertig, Code {code} ---",
 "log_no_output": "(keine Ausgabe)", "log_reboot": "WICHTIG: Starten Sie den PC neu, damit die Änderungen wirken.",
 "fix_done_hint": "Reparatur angewendet. Diagnose erneut ausführen.",
 "fix_running": "Reparatur wird ausgeführt…",
 "log_speed_title": "=== Geschwindigkeitstest ===", "log_speed_result": "Downloadgeschwindigkeit: {mbps:.1f} MBit/s ({mb:.1f} MB in {sec:.1f} s)",
 "log_speed_fail": "Messung fehlgeschlagen: {err}", "speed_measuring": "Geschwindigkeit wird gemessen…",
 "log_adapter_restart": "--- Adapter wird neu gestartet: {name} ---",
 "adapter_warn_title": "Adapter", "adapter_warn_text": "Aktiver Adapter nicht gefunden. Zuerst Diagnose ausführen.",
 "ping_monitor_started": "Ping-Monitor gestartet (8.8.8.8).", "ping_monitor_stopped": "Ping-Monitor gestoppt.",
 "report_saved": "Bericht gespeichert:\n{path}", "report_save_fail": "Speichern fehlgeschlagen: {err}",
 "report_title": "Bericht", "report_date": "Datum: {date}", "report_admin": "Administrator: {yes}",
 "report_log": "Protokoll:", "yes_word": "ja", "no_word": "nein",
 "interfaces_error": "Schnittstellen konnten nicht aufgelistet werden.", "dns_auto_note": "DNS automatisch",
 "adapter_count": "Adapter: {n}", "total_word": "GESAMT:",
 "fix_code_line": "[{name}] {dns} — Code {code}",
},
"fr": {
 "app_title": "Diagnostic Internet", "run_diagnostics": "▶  Lancer le diagnostic",
 "speed_test": "Vitesse Internet", "ping_monitor_start": "Démarrer le moniteur ping",
 "ping_monitor_stop": "Arrêter le moniteur ping", "save_report": "Enregistrer le rapport",
 "admin_yes": "Administrateur : oui", "admin_no": "Administrateur : non (certaines réparations indisponibles)",
 "relaunch_admin": "Redémarrer en administrateur", "language": "Langue", "theme": "Thème",
 "theme_light": "Clair", "theme_dark": "Sombre", "theme_ocean": "Océan", "theme_forest": "Forêt", "theme_sunset": "Coucher de soleil",
 "results": "Résultats", "status_col": "État", "detail_col": "Vérification / détails",
 "fixes": "Réparer les problèmes", "log_title": "Journal", "chart_title": "Graphique de vitesse",
 "chart_download": "Vitesse de téléchargement", "chart_ping": "Ping (latence)",
 "chart_current": "Actuel : {v:.1f} {unit}", "chart_avg": "Moyenne : {v:.1f} {unit}", "chart_max": "Max : {v:.1f} {unit}",
 "chart_no_data": "Aucune donnée pour le moment. Lancez un test de vitesse ou le moniteur ping.",
 "unit_mbps": "Mbit/s", "unit_ms": "ms",
 "ready_hint": "Prêt. Cliquez sur « Lancer le diagnostic ».",
 "diag_started": "=== Diagnostic lancé ===", "diag_done": "=== Diagnostic terminé ===",
 "diag_running": "Diagnostic en cours…", "all_ok": "Tout va bien : aucun problème trouvé.",
 "issues_found": "Problèmes trouvés : {n}. Voir les résultats et les boutons ci-dessous.",
 "progress_adapters": "Lecture des adaptateurs réseau…", "progress_gateway": "Vérification de la passerelle {host}…",
 "progress_dns": "Vérification DNS…", "progress_internet": "Vérification des serveurs externes (ping)…",
 "progress_http": "Vérification HTTP/HTTPS…", "progress_public": "Récupération de l’IP publique…",
 "check_adapters": "Adaptateurs réseau", "adapters_not_found": "Aucun adaptateur trouvé.",
 "no_adapter_ip": "Aucun adaptateur avec IP. Vérifiez le câble / Wi-Fi.",
 "apipa_only": "{name} : seulement 169.254.x.x — DHCP n’a pas donné d’IP. Essayez « Renouveler l’IP ».",
 "adapter_ok": "{name} : {ips}",
 "gateway_name": "Passerelle ({host})", "default_gateway": "Passerelle par défaut",
 "gateway_not_set": "Non définie. Normal si l’IP est manuelle.",
 "gateway_no_response": "La passerelle ne répond pas. Problème entre le PC et le routeur (Wi-Fi/câble).",
 "packet_loss": "Perte de paquets : {detail}",
 "ping_detail": "moy. {avg} ms (min {min}, max {max}), perte {lost}%, reçu {recv}/{sent}",
 "dns_name": "Résolution DNS", "dns_ok": "www.google.com → {ip} ({ms:.0f} ms)",
 "dns_fail": "Les noms ne se résolvent pas. Essayez « Vider le cache DNS » ou DNS 8.8.8.8.",
 "internet_name": "Internet (ping 8.8.8.8)", "internet_loss": "Il y a des pertes : {detail}",
 "internet_no_ping": "Le serveur ne répond pas au ping (bloqué ?). Vérification HTTP ci-dessous.",
 "http_name": "HTTP/HTTPS (Google)", "http_ok": "Réponse {code} en {ms:.0f} ms",
 "http_unexpected": "Réponse inattendue : {code}",
 "http_fail": "Aucune réponse. Internet indisponible ou port 443 bloqué.",
 "public_ip_name": "IP publique", "public_ip_fail": "Impossible à détecter (service indisponible).",
 "dns_servers_name": "DNS de l’adaptateur", "dns_strange": "DNS étrange : {list}",
 "status_ok": "● OK", "status_warn": "▲ Attention", "status_fail": "✕ ERREUR",
 "internal_error": "Erreur interne : {err}",
 "fix_flushdns": "Vider le cache DNS", "fix_flushdns_confirm": "Vider le cache DNS Windows ? La connexion reste active.",
 "fix_renew": "Renouveler l’IP (release/renew)", "fix_renew_confirm": "Libérer et renouveler l’IP ? La connexion sera coupée quelques secondes.",
 "fix_proxy": "Réinitialiser le proxy", "fix_proxy_confirm": "Réinitialiser le proxy système (WinHTTP) ?",
 "fix_dns_google": "DNS en 8.8.8.8 / 1.1.1.1", "fix_dns_google_confirm": "Définir les DNS 8.8.8.8 et 1.1.1.1 sur toutes les interfaces ?",
 "fix_dns_dhcp": "DNS automatique (DHCP)", "fix_dns_dhcp_confirm": "Revenir au DNS automatique sur toutes les interfaces ?",
 "fix_winsock": "Réinitialiser Winsock", "fix_winsock_confirm": "Réinitialiser Winsock ? Redémarrage requis ; certains programmes perdront leurs réglages réseau.",
 "fix_ipreset": "Réinitialiser la pile IP", "fix_ipreset_confirm": "Réinitialiser la pile IP ? Redémarrage requis.",
 "fix_restart_adapter": "Redémarrer l’adaptateur actif", "fix_restart_adapter_confirm": "Désactiver puis activer l’adaptateur « {name} » ? Internet sera coupé quelques secondes.",
 "confirm_title": "Confirmation",
 "log_fix_start": "--- Réparation : {fixkey} ---", "log_fix_done": "--- Terminé, code {code} ---",
 "log_no_output": "(aucune sortie)", "log_reboot": "IMPORTANT : redémarrez l’ordinateur pour appliquer les changements.",
 "fix_done_hint": "Réparation appliquée. Relancez le diagnostic.",
 "fix_running": "Réparation en cours…",
 "log_speed_title": "=== Test de vitesse ===", "log_speed_result": "Vitesse de téléchargement : {mbps:.1f} Mbit/s ({mb:.1f} Mo en {sec:.1f} s)",
 "log_speed_fail": "Mesure impossible : {err}", "speed_measuring": "Mesure de la vitesse…",
 "log_adapter_restart": "--- Redémarrage de l’adaptateur : {name} ---",
 "adapter_warn_title": "Adaptateur", "adapter_warn_text": "Adaptateur actif introuvable. Lancez d’abord le diagnostic.",
 "ping_monitor_started": "Moniteur ping démarré (8.8.8.8).", "ping_monitor_stopped": "Moniteur ping arrêté.",
 "report_saved": "Rapport enregistré :\n{path}", "report_save_fail": "Échec de l’enregistrement : {err}",
 "report_title": "Rapport", "report_date": "Date : {date}", "report_admin": "Administrateur : {yes}",
 "report_log": "Journal :", "yes_word": "oui", "no_word": "non",
 "interfaces_error": "Impossible de lister les interfaces.", "dns_auto_note": "DNS automatique",
 "adapter_count": "Adaptateurs : {n}", "total_word": "TOTAL :",
 "fix_code_line": "[{name}] {dns} — code {code}",
},
"zh": {
 "app_title": "网络诊断", "run_diagnostics": "▶  开始诊断",
 "speed_test": "网速测试", "ping_monitor_start": "开始 Ping 监测",
 "ping_monitor_stop": "停止 Ping 监测", "save_report": "保存报告",
 "admin_yes": "管理员：是", "admin_no": "管理员：否（某些修复不可用）",
 "relaunch_admin": "以管理员身份重启", "language": "语言", "theme": "主题",
 "theme_light": "浅色", "theme_dark": "深色", "theme_ocean": "海洋", "theme_forest": "森林", "theme_sunset": "日落",
 "results": "检查结果", "status_col": "状态", "detail_col": "检查 / 详情",
 "fixes": "修复问题", "log_title": "日志", "chart_title": "速度图表",
 "chart_download": "下载速度", "chart_ping": "Ping（延迟）",
 "chart_current": "当前：{v:.1f} {unit}", "chart_avg": "平均：{v:.1f} {unit}", "chart_max": "最大：{v:.1f} {unit}",
 "chart_no_data": "暂无数据。请运行网速测试或启动 Ping 监测。",
 "unit_mbps": "Mbps", "unit_ms": "毫秒",
 "ready_hint": "就绪。点击“开始诊断”。",
 "diag_started": "=== 诊断开始 ===", "diag_done": "=== 诊断完成 ===",
 "diag_running": "诊断进行中…", "all_ok": "一切正常：未发现问题。",
 "issues_found": "发现 {n} 个问题。见下方结果和修复按钮。",
 "progress_adapters": "正在读取网络适配器…", "progress_gateway": "正在检查网关 {host}…",
 "progress_dns": "正在检查 DNS 解析…", "progress_internet": "正在检查外部服务器 (ping)…",
 "progress_http": "正在检查 HTTP/HTTPS…", "progress_public": "正在获取公网 IP…",
 "check_adapters": "网络适配器", "adapters_not_found": "未找到适配器。",
 "no_adapter_ip": "没有带 IP 的适配器。请检查网线 / Wi-Fi。",
 "apipa_only": "{name}：仅 169.254.x.x — DHCP 未分配 IP。请尝试“续订 IP”。",
 "adapter_ok": "{name}：{ips}",
 "gateway_name": "网关 ({host})", "default_gateway": "默认网关",
 "gateway_not_set": "未设置。如果 IP 为手动设置则正常。",
 "gateway_no_response": "网关无响应。电脑与路由器之间存在问题（Wi-Fi/网线）。",
 "packet_loss": "丢包：{detail}",
 "ping_detail": "平均 {avg} 毫秒（最小 {min}，最大 {max}），丢包 {lost}% ，收到 {recv}/{sent}",
 "dns_name": "DNS 解析", "dns_ok": "www.google.com → {ip}（{ms:.0f} 毫秒）",
 "dns_fail": "无法解析域名。请尝试“清除 DNS 缓存”或将 DNS 改为 8.8.8.8。",
 "internet_name": "互联网 (ping 8.8.8.8)", "internet_loss": "存在丢包：{detail}",
 "internet_no_ping": "服务器不响应 ping（可能被阻止）。下面检查 HTTP。",
 "http_name": "HTTP/HTTPS (Google)", "http_ok": "响应 {code}，用时 {ms:.0f} 毫秒",
 "http_unexpected": "意外响应：{code}",
 "http_fail": "无响应。网络不可用或 443 端口被阻止。",
 "public_ip_name": "公网 IP", "public_ip_fail": "无法获取（服务不可用）。",
 "dns_servers_name": "适配器 DNS", "dns_strange": "异常 DNS：{list}",
 "status_ok": "● 正常", "status_warn": "▲ 警告", "status_fail": "✕ 错误",
 "internal_error": "内部错误：{err}",
 "fix_flushdns": "清除 DNS 缓存", "fix_flushdns_confirm": "清除 Windows DNS 缓存？连接不会中断。",
 "fix_renew": "续订 IP (release/renew)", "fix_renew_confirm": "释放并续订 IP？网络会中断几秒。",
 "fix_proxy": "重置代理设置", "fix_proxy_confirm": "重置系统代理 (WinHTTP)？",
 "fix_dns_google": "DNS 改为 8.8.8.8 / 1.1.1.1", "fix_dns_google_confirm": "在所有接口上设置 DNS 8.8.8.8 和 1.1.1.1？",
 "fix_dns_dhcp": "DNS 自动 (DHCP)", "fix_dns_dhcp_confirm": "在所有接口恢复自动 DNS？",
 "fix_winsock": "重置 Winsock", "fix_winsock_confirm": "重置 Winsock 网络栈？需要重启，部分程序会丢失网络设置。",
 "fix_ipreset": "重置 IP 栈", "fix_ipreset_confirm": "重置 IP 栈？需要重启。",
 "fix_restart_adapter": "重启活动适配器", "fix_restart_adapter_confirm": "禁用并启用适配器“{name}”？网络会中断几秒。",
 "confirm_title": "确认",
 "log_fix_start": "--- 修复：{fixkey} ---", "log_fix_done": "--- 完成，代码 {code} ---",
 "log_no_output": "（无输出）", "log_reboot": "重要：请重启电脑使更改生效。",
 "fix_done_hint": "修复完成。请重新运行诊断。",
 "fix_running": "正在修复…",
 "log_speed_title": "=== 网速测试 ===", "log_speed_result": "下载速度：{mbps:.1f} Mbps（{mb:.1f} MB，用时 {sec:.1f} 秒）",
 "log_speed_fail": "测速失败：{err}", "speed_measuring": "正在测速…",
 "log_adapter_restart": "--- 重启适配器：{name} ---",
 "adapter_warn_title": "适配器", "adapter_warn_text": "未找到活动适配器。请先运行诊断。",
 "ping_monitor_started": "Ping 监测已开始 (8.8.8.8)。", "ping_monitor_stopped": "Ping 监测已停止。",
 "report_saved": "报告已保存：\n{path}", "report_save_fail": "保存失败：{err}",
 "report_title": "报告", "report_date": "日期：{date}", "report_admin": "管理员：{yes}",
 "report_log": "日志：", "yes_word": "是", "no_word": "否",
 "interfaces_error": "无法列出接口。", "dns_auto_note": "DNS 自动",
 "adapter_count": "适配器数量：{n}", "total_word": "总计：",
 "fix_code_line": "[{name}] {dns} — 代码 {code}",
},
"ja": {
 "app_title": "インターネット診断", "run_diagnostics": "▶  診断を開始",
 "speed_test": "回線速度", "ping_monitor_start": "Ping監視を開始",
 "ping_monitor_stop": "Ping監視を停止", "save_report": "レポートを保存",
 "admin_yes": "管理者：はい", "admin_no": "管理者：いいえ（一部の修復は使用不可）",
 "relaunch_admin": "管理者として再起動", "language": "言語", "theme": "テーマ",
 "theme_light": "ライト", "theme_dark": "ダーク", "theme_ocean": "オーシャン", "theme_forest": "フォレスト", "theme_sunset": "サンセット",
 "results": "チェック結果", "status_col": "状態", "detail_col": "チェック / 詳細",
 "fixes": "問題を修復", "log_title": "ログ", "chart_title": "速度グラフ",
 "chart_download": "ダウンロード速度", "chart_ping": "Ping（遅延）",
 "chart_current": "現在：{v:.1f} {unit}", "chart_avg": "平均：{v:.1f} {unit}", "chart_max": "最大：{v:.1f} {unit}",
 "chart_no_data": "データはまだありません。速度テストまたはPing監視を実行してください。",
 "unit_mbps": "Mbps", "unit_ms": "ms",
 "ready_hint": "準備完了。「診断を開始」をクリックしてください。",
 "diag_started": "=== 診断開始 ===", "diag_done": "=== 診断完了 ===",
 "diag_running": "診断中…", "all_ok": "問題はありません。",
 "issues_found": "問題が {n} 件見つかりました。下の結果と修復ボタンを確認してください。",
 "progress_adapters": "ネットワークアダプターを取得中…", "progress_gateway": "ゲートウェイ {host} を確認中…",
 "progress_dns": "名前解決 (DNS) を確認中…", "progress_internet": "外部サーバーを確認中 (ping)…",
 "progress_http": "HTTP/HTTPS を確認中…", "progress_public": "グローバルIPを取得中…",
 "check_adapters": "ネットワークアダプター", "adapters_not_found": "アダプターが見つかりません。",
 "no_adapter_ip": "IPを持つアダプターがありません。ケーブル / Wi-Fi を確認してください。",
 "apipa_only": "{name}：169.254.x.x のみ — DHCPがIPを割り当てていません。「IPを更新」を試してください。",
 "adapter_ok": "{name}：{ips}",
 "gateway_name": "ゲートウェイ ({host})", "default_gateway": "デフォルトゲートウェイ",
 "gateway_not_set": "設定されていません。手動IPなら正常です。",
 "gateway_no_response": "ゲートウェイが応答しません。PCとルーター間の問題です (Wi-Fi/ケーブル)。",
 "packet_loss": "パケットロス：{detail}",
 "ping_detail": "平均 {avg} ms（最小 {min}、最大 {max}）、ロス {lost}%、受信 {recv}/{sent}",
 "dns_name": "名前解決 (DNS)", "dns_ok": "www.google.com → {ip}（{ms:.0f} ms）",
 "dns_fail": "名前を解決できません。「DNSキャッシュをクリア」か DNS を 8.8.8.8 に変更してください。",
 "internet_name": "インターネット (ping 8.8.8.8)", "internet_loss": "ロスがあります：{detail}",
 "internet_no_ping": "サーバーがpingに応答しません（ブロックの可能性）。下でHTTPを確認します。",
 "http_name": "HTTP/HTTPS (Google)", "http_ok": "応答 {code}（{ms:.0f} ms）",
 "http_unexpected": "予期しない応答：{code}",
 "http_fail": "応答なし。インターネット利用不可、またはポート443がブロックされています。",
 "public_ip_name": "グローバルIP", "public_ip_fail": "取得できませんでした（サービス利用不可）。",
 "dns_servers_name": "アダプターのDNS", "dns_strange": "奇妙なDNS：{list}",
 "status_ok": "● OK", "status_warn": "▲ 警告", "status_fail": "✕ エラー",
 "internal_error": "内部エラー：{err}",
 "fix_flushdns": "DNSキャッシュをクリア", "fix_flushdns_confirm": "WindowsのDNSキャッシュをクリアしますか？接続は維持されます。",
 "fix_renew": "IPを更新 (release/renew)", "fix_renew_confirm": "IPを解放して再取得しますか？数秒間接続が切れます。",
 "fix_proxy": "プロキシをリセット", "fix_proxy_confirm": "システムプロキシ (WinHTTP) をリセットしますか？",
 "fix_dns_google": "DNSを 8.8.8.8 / 1.1.1.1 に変更", "fix_dns_google_confirm": "すべてのインターフェースのDNSを 8.8.8.8 と 1.1.1.1 に設定しますか？",
 "fix_dns_dhcp": "DNSを自動に戻す (DHCP)", "fix_dns_dhcp_confirm": "すべてのインターフェースでDNS自動に戻しますか？",
 "fix_winsock": "Winsockをリセット", "fix_winsock_confirm": "Winsockをリセットしますか？再起動が必要で、一部のアプリのネットワーク設定が失われます。",
 "fix_ipreset": "IPスタックをリセット", "fix_ipreset_confirm": "IPスタックをリセットしますか？再起動が必要です。",
 "fix_restart_adapter": "アクティブアダプターを再起動", "fix_restart_adapter_confirm": "アダプター「{name}」を無効化して有効化しますか？数秒間接続が切れます。",
 "confirm_title": "確認",
 "log_fix_start": "--- 修復：{fixkey} ---", "log_fix_done": "--- 完了、コード {code} ---",
 "log_no_output": "（出力なし）", "log_reboot": "重要：変更を有効にするためPCを再起動してください。",
 "fix_done_hint": "修復が適用されました。診断を再実行してください。",
 "fix_running": "修復中…",
 "log_speed_title": "=== 速度テスト ===", "log_speed_result": "ダウンロード速度：{mbps:.1f} Mbps（{mb:.1f} MB / {sec:.1f} 秒）",
 "log_speed_fail": "測定できませんでした：{err}", "speed_measuring": "速度を測定中…",
 "log_adapter_restart": "--- アダプターを再起動：{name} ---",
 "adapter_warn_title": "アダプター", "adapter_warn_text": "アクティブなアダプターが見つかりません。先に診断を実行してください。",
 "ping_monitor_started": "Ping監視を開始しました (8.8.8.8)。", "ping_monitor_stopped": "Ping監視を停止しました。",
 "report_saved": "レポートを保存しました：\n{path}", "report_save_fail": "保存できませんでした：{err}",
 "report_title": "レポート", "report_date": "日付：{date}", "report_admin": "管理者：{yes}",
 "report_log": "ログ：", "yes_word": "はい", "no_word": "いいえ",
 "interfaces_error": "インターフェースを一覧できませんでした。", "dns_auto_note": "DNS自動",
 "adapter_count": "アダプター数：{n}", "total_word": "合計：",
 "fix_code_line": "[{name}] {dns} — コード {code}",
},
"ko": {
 "app_title": "인터넷 진단", "run_diagnostics": "▶  진단 시작",
 "speed_test": "인터넷 속도", "ping_monitor_start": "핑 모니터링 시작",
 "ping_monitor_stop": "핑 모니터링 중지", "save_report": "보고서 저장",
 "admin_yes": "관리자: 예", "admin_no": "관리자: 아니오 (일부 수정 불가)",
 "relaunch_admin": "관리자 권한으로 다시 시작", "language": "언어", "theme": "테마",
 "theme_light": "라이트", "theme_dark": "다크", "theme_ocean": "오션", "theme_forest": "포레스트", "theme_sunset": "선셋",
 "results": "검사 결과", "status_col": "상태", "detail_col": "검사 / 세부 정보",
 "fixes": "문제 수정", "log_title": "로그", "chart_title": "속도 그래프",
 "chart_download": "다운로드 속도", "chart_ping": "핑 (지연)",
 "chart_current": "현재: {v:.1f} {unit}", "chart_avg": "평균: {v:.1f} {unit}", "chart_max": "최대: {v:.1f} {unit}",
 "chart_no_data": "아직 데이터가 없습니다. 속도 테스트나 핑 모니터링을 실행하세요.",
 "unit_mbps": "Mbps", "unit_ms": "ms",
 "ready_hint": "준비 완료. “진단 시작”을 클릭하세요.",
 "diag_started": "=== 진단 시작 ===", "diag_done": "=== 진단 완료 ===",
 "diag_running": "진단 중…", "all_ok": "이상 없음: 문제가 없습니다.",
 "issues_found": "문제 {n}개 발견. 아래 결과와 수정 버튼을 확인하세요.",
 "progress_adapters": "네트워크 어댑터 가져오는 중…", "progress_gateway": "게이트웨이 {host} 확인 중…",
 "progress_dns": "이름 확인 (DNS) 중…", "progress_internet": "외부 서버 확인 중 (ping)…",
 "progress_http": "HTTP/HTTPS 확인 중…", "progress_public": "공인 IP 가져오는 중…",
 "check_adapters": "네트워크 어댑터", "adapters_not_found": "어댑터를 찾을 수 없습니다.",
 "no_adapter_ip": "IP가 있는 어댑터가 없습니다. 케이블 / Wi-Fi를 확인하세요.",
 "apipa_only": "{name}: 169.254.x.x 주소만 있음 — DHCP가 IP를 할당하지 않았습니다. “IP 갱신”을 시도하세요.",
 "adapter_ok": "{name}: {ips}",
 "gateway_name": "게이트웨이 ({host})", "default_gateway": "기본 게이트웨이",
 "gateway_not_set": "설정되지 않았습니다. 수동 IP이면 정상입니다.",
 "gateway_no_response": "게이트웨이가 응답하지 않습니다. PC와 라우터 사이 문제입니다 (Wi-Fi/케이블).",
 "packet_loss": "패킷 손실: {detail}",
 "ping_detail": "평균 {avg} ms (최소 {min}, 최대 {max}), 손실 {lost}%, 수신 {recv}/{sent}",
 "dns_name": "이름 확인 (DNS)", "dns_ok": "www.google.com → {ip} ({ms:.0f} ms)",
 "dns_fail": "이름을 확인할 수 없습니다. “DNS 캐시 지우기”를 시도하거나 DNS를 8.8.8.8로 바꾸세요.",
 "internet_name": "인터넷 (ping 8.8.8.8)", "internet_loss": "손실이 있습니다: {detail}",
 "internet_no_ping": "서버가 ping에 응답하지 않습니다 (차단 가능). 아래 HTTP를 확인합니다.",
 "http_name": "HTTP/HTTPS (Google)", "http_ok": "응답 {code}, {ms:.0f} ms",
 "http_unexpected": "예상치 못한 응답: {code}",
 "http_fail": "응답 없음. 인터넷을 사용할 수 없거나 443 포트가 차단되었습니다.",
 "public_ip_name": "공인 IP 주소", "public_ip_fail": "확인할 수 없습니다 (서비스 사용 불가).",
 "dns_servers_name": "어댑터 DNS 서버", "dns_strange": "이상한 DNS: {list}",
 "status_ok": "● OK", "status_warn": "▲ 경고", "status_fail": "✕ 오류",
 "internal_error": "내부 오류: {err}",
 "fix_flushdns": "DNS 캐시 지우기", "fix_flushdns_confirm": "Windows DNS 캐시를 지우시겠습니까? 연결은 유지됩니다.",
 "fix_renew": "IP 갱신 (release/renew)", "fix_renew_confirm": "IP를 해제하고 다시 받으시겠습니까? 몇 초 동안 연결이 끊깁니다.",
 "fix_proxy": "프록시 설정 초기화", "fix_proxy_confirm": "시스템 프록시 (WinHTTP)를 초기화하시겠습니까?",
 "fix_dns_google": "DNS를 8.8.8.8 / 1.1.1.1로 변경", "fix_dns_google_confirm": "모든 인터페이스에 DNS 8.8.8.8 및 1.1.1.1을 설정하시겠습니까?",
 "fix_dns_dhcp": "DNS 자동 (DHCP)", "fix_dns_dhcp_confirm": "모든 인터페이스를 자동 DNS로 되돌리시겠습니까?",
 "fix_winsock": "Winsock 초기화", "fix_winsock_confirm": "Winsock을 초기화하시겠습니까? 재부팅이 필요하며 일부 프로그램의 네트워크 설정이 사라질 수 있습니다.",
 "fix_ipreset": "IP 스택 초기화", "fix_ipreset_confirm": "IP 스택을 초기화하시겠습니까? 재부팅이 필요합니다.",
 "fix_restart_adapter": "활성 어댑터 다시 시작", "fix_restart_adapter_confirm": "어댑터 “{name}”을 비활성화하고 다시 활성화하시겠습니까? 몇 초 동안 인터넷이 끊깁니다.",
 "confirm_title": "확인",
 "log_fix_start": "--- 수정: {fixkey} ---", "log_fix_done": "--- 완료, 코드 {code} ---",
 "log_no_output": "(출력 없음)", "log_reboot": "중요: 변경을 적용하려면 컴퓨터를 다시 시작하세요.",
 "fix_done_hint": "수정이 적용되었습니다. 진단을 다시 실행하세요.",
 "fix_running": "수정을 적용하는 중…",
 "log_speed_title": "=== 속도 테스트 ===", "log_speed_result": "다운로드 속도: {mbps:.1f} Mbps ({mb:.1f} MB, {sec:.1f}초)",
 "log_speed_fail": "측정할 수 없습니다: {err}", "speed_measuring": "속도 측정 중…",
 "log_adapter_restart": "--- 어댑터 다시 시작: {name} ---",
 "adapter_warn_title": "어댑터", "adapter_warn_text": "활성 어댑터를 찾을 수 없습니다. 먼저 진단을 실행하세요.",
 "ping_monitor_started": "핑 모니터링을 시작했습니다 (8.8.8.8).", "ping_monitor_stopped": "핑 모니터링을 중지했습니다.",
 "report_saved": "보고서가 저장되었습니다:\n{path}", "report_save_fail": "저장할 수 없습니다: {err}",
 "report_title": "보고서", "report_date": "날짜: {date}", "report_admin": "관리자: {yes}",
 "report_log": "로그:", "yes_word": "예", "no_word": "아니오",
 "interfaces_error": "인터페이스 목록을 가져올 수 없습니다.", "dns_auto_note": "DNS 자동",
 "adapter_count": "어댑터: {n}", "total_word": "합계:",
 "fix_code_line": "[{name}] {dns} — 코드 {code}",
},
}

# ---------------------------------------------------------------- themes


HELP_TITLES = {
    "en": "Help", "ru": "Справка", "es": "Ayuda", "pt": "Ajuda", "de": "Hilfe",
    "fr": "Aide", "zh": "帮助", "ja": "ヘルプ", "ko": "도움말",
}

HELP_TEXT_RU = """КАК ПОЛЬЗОВАТЬСЯ

1. Нажмите «Запустить диагностику» — программа проверит адаптер, шлюз, DNS, интернет, HTTP и внешний IP.
2. Если найдена проблема — нажмите нужную кнопку в блоке «Исправление проблем», затем запустите диагностику ещё раз.
3. Мониторинг ping идёт сам с момента запуска программы и работает постоянно, пока окно открыто. Кнопка «Стоп мониторинга ping» останавливает его, «Пуск мониторинга ping» запускает снова.
4. «Скорость интернета» замеряет скорость загрузки. На время замера ping-мониторинг ставится на паузу и потом продолжается сам.
5. «Сохранить отчёт» пишет файл отчёта на рабочий стол.

ЧТО ОЗНАЧАЮТ ПАРАМЕТРЫ

Состояния: OK — всё в порядке (зелёный). Внимание — есть проблема, но интернет может работать (жёлтый). ОШИБКА — интернет или узел недоступен (красный).

• Сетевые адаптеры — сетевые карты ПК и их IP-адреса. Адрес вида 169.254.x.x означает: DHCP не выдал IP, точнее «Обновить IP-адрес».
• Шлюз — ваш роутер. Указан его адрес и результат ping: среднее время ответа в мс (миллисекундах), минимум и максимум, потери в процентах и сколько пакетов дошло (например 4/4). Нет ответа шлюза — проблема между ПК и роутером: кабель или Wi-Fi.
• Разрешение имён (DNS) — перевод имени сайта в IP-адрес. Если не работает — попробуйте «Очистить кэш DNS» или кнопки смены DNS.
• Интернет (ping 8.8.8.8) — доступность внешнего сервера Google и потери пакетов. Потери выше 0% — связь рвётся или перегружена.
• HTTP/HTTPS — ответ сервера Google (код 200–399 — нормально) и время ответа в мс.
• Внешний IP-адрес — ваш адрес в интернете, его видит провайдер и сайты.
• DNS-серверы адаптера — адреса DNS, которые использует подключение.

ГРАФИКИ

• Скорость загрузки — Мбит/с. Под графиком: сейчас, среднее и максимум за замер.
• Ping (задержка) — миллисекунды (мс) до 8.8.8.8. Чем меньше, тем лучше: до 30 мс — отлично, 30–80 — нормально, выше 100 — заметно в играх и звонках. Резкие скачки и просадки к нулю — обрывы связи. График прокручивается: видны последние показания, мониторинг при этом продолжается.
• Сетка и цифры слева — шкала графика.

КНОПКИ ИСПРАВЛЕНИЯ

• Очистить кэш DNS — безопасно, соединение не рвётся.
• Обновить IP-адрес, Сбросить прокси, Сменить DNS на 8.8.8.8 / 1.1.1.1, Вернуть DNS автоматически, Перезапустить адаптер — нужны права администратора (кнопка «Перезапустить от администратора» сверху).
• Сбросить Winsock и Сбросить стек IP — требуют перезагрузки ПК после применения.
• «Обновить IP-адрес» и перезапуск адаптера на несколько секунд рвут интернет.

УСТРОЙСТВА СЕТИ И ПРОЦЕССЫ

• Кнопка «Устройства сети» проверяет вашу локальную сеть: находит включённые устройства, показывает их IP- и MAC-адреса, производителя, имя и роль (роутер, этот ПК или другое устройство).
• Кнопка «Процессы» показывает запущенные программы: сколько они берут CPU (процессора) в процентах, оперативной памяти (ОЗУ) в мегабайтах, сколько читают и пишут на диск, сколько у них сетевых соединений, путь к файлу и важность процесса. «Критический — не завершать» означает: это системный процесс Windows, его завершение может остановить компьютер. Такое нельзя завершать. Системные процессы Windows тоже лучше не трогать. Не завершайте процессы, если не уверены, что это за программа.

НАСТРОЙКИ

Язык и тема сохраняются и применяются снова при следующем запуске. Лечение не применяется само: программа ничего не меняет без нажатия кнопки и подтверждения.
"""

HELP_TEXT_EN = """HOW TO USE

1. Click "Run diagnostics" — the program checks the adapter, gateway, DNS, internet, HTTP and your public IP.
2. If a problem is found, click the matching button in "Fix problems", then run diagnostics again.
3. The ping monitor starts by itself when the program opens and runs all the time while the window is open. "Stop ping monitor" pauses it, "Start ping monitor" resumes it.
4. "Internet speed" measures download speed. The ping monitor pauses during the measurement and then resumes by itself.
5. "Save report" writes a report file to the Desktop.

WHAT THE PARAMETERS MEAN

States: OK — everything is fine (green). Warning — there is a problem, but the internet may still work (yellow). ERROR — the internet or the host is unavailable (red).

• Network adapters — this PC's network cards and their IP addresses. An address like 169.254.x.x means DHCP did not assign an IP; try "Renew IP address".
• Gateway — your router. It shows its address and the ping result: average response time in ms (milliseconds), minimum and maximum, loss in percent, and packets received (for example 4/4). No gateway answer means a problem between this PC and the router: cable or Wi-Fi.
• Name resolution (DNS) — turning a site name into an IP address. If it fails, try "Flush DNS cache" or the DNS buttons.
• Internet (ping 8.8.8.8) — reachability of Google's server and packet loss. Loss above 0% means the connection drops or is overloaded.
• HTTP/HTTPS — the Google server answer (code 200-399 is normal) and the response time in ms.
• Public IP address — your address on the internet, as seen by the provider and sites.
• Adapter DNS servers — the DNS addresses this connection uses.

GRAPHS

• Download speed — Mbit/s. Under the graph: current, average and maximum for the measurement.
• Ping (latency) — milliseconds (ms) to 8.8.8.8. Lower is better: under 30 ms is great, 30-80 ms is normal, above 100 ms is noticeable in games and calls. Sharp spikes and drops to zero mean connection breaks. The graph scrolls: it shows the latest readings while monitoring keeps going.
• The grid and the numbers on the left are the graph scale.

FIX BUTTONS

• Flush DNS cache — safe, the connection stays up.
• Renew IP address, Reset proxy, Set DNS to 8.8.8.8 / 1.1.1.1, DNS automatic, Restart adapter — these need administrator rights (button "Restart as administrator" above).
• Reset Winsock and Reset IP stack — require a PC reboot after applying.
• "Renew IP address" and adapter restart drop the internet for a few seconds.

NETWORK DEVICES AND PROCESSES

• The "Network devices" button checks your local network: it finds switched-on devices and shows their IP and MAC addresses, vendor, name and role (router, this PC or another device).
• The "Processes" button shows running programs: how much CPU (processor) they use in percent, RAM in megabytes, how much they read and write on disk, how many network connections they have, the file path and the importance of the process. "Critical — do not end" means: this is a Windows system process and ending it can stop the computer. Never end it. Do not end Windows system processes either. Do not end a process if you are not sure what program it is.

SETTINGS

Language and theme are saved and applied again at the next start. Nothing is changed automatically: the program changes nothing without a button click and your confirmation.
"""


THEMES = {
    "light": {
        "bg": "#f3f4f6", "fg": "#23272c", "panel": "#fbfbfc", "button": "#e6e8eb",
        "button_active": "#d3dde6", "border": "#c3c8ce", "muted": "#71777f",
        "log_bg": "#fbfbfc", "log_fg": "#23272c", "chart_bg": "#fbfbfc",
        "chart_line": "#5f7d99", "chart_grid": "#dde1e5", "chart_text": "#23272c",
        "ok": "#4d7a52", "warn": "#9a6b2f", "fail": "#a24a4a", "accent": "#64809c",
    },
    "dark": {
        "bg": "#101214", "fg": "#d7dbde", "panel": "#17191c", "button": "#23262b",
        "button_active": "#2e333a", "border": "#3a3f46", "muted": "#8b939c",
        "log_bg": "#0b0c0e", "log_fg": "#d7dbde", "chart_bg": "#121417",
        "chart_line": "#7ea4bb", "chart_grid": "#2c3036", "chart_text": "#d7dbde",
        "ok": "#7fae84", "warn": "#c7a15c", "fail": "#cd8a8a", "accent": "#7f9fb5",
    },
    "ocean": {
        "bg": "#2e383f", "fg": "#dce5ea", "panel": "#39444b", "button": "#47545d",
        "button_active": "#55656f", "border": "#5d6b74", "muted": "#a3b0b8",
        "log_bg": "#252e34", "log_fg": "#dce5ea", "chart_bg": "#333e45",
        "chart_line": "#8dafc2", "chart_grid": "#4d5a62", "chart_text": "#dce5ea",
        "ok": "#82b08a", "warn": "#c2a15f", "fail": "#cc8d8d", "accent": "#84a9bd",
    },
    "forest": {
        "bg": "#2f3833", "fg": "#dde6df", "panel": "#3a453e", "button": "#48544c",
        "button_active": "#556259", "border": "#5f6d62", "muted": "#a5b3a9",
        "log_bg": "#262f2a", "log_fg": "#dde6df", "chart_bg": "#333d37",
        "chart_line": "#8fb59b", "chart_grid": "#4c5951", "chart_text": "#dde6df",
        "ok": "#83b08a", "warn": "#c0a15f", "fail": "#cb8c8c", "accent": "#84ad90",
    },
    "sunset": {
        "bg": "#38332f", "fg": "#e9e1d8", "panel": "#44403b", "button": "#524c46",
        "button_active": "#60574e", "border": "#6b6259", "muted": "#b3a89d",
        "log_bg": "#2f2b28", "log_fg": "#e9e1d8", "chart_bg": "#3d3935",
        "chart_line": "#c8a586", "chart_grid": "#57504a", "chart_text": "#e9e1d8",
        "ok": "#8db08a", "warn": "#c7a55e", "fail": "#cf8f8c", "accent": "#bb9a7d",
    },
}

SETTINGS = load_settings()


def t(key, **kw):
    lang = SETTINGS.get("lang", "en")
    text = STRINGS.get(lang, STRINGS["en"]).get(key)
    if text is None:
        text = STRINGS["en"].get(key, key)
    if kw:
        try:
            return text.format(**kw)
        except Exception:
            return text
    return text


def theme():
    return THEMES.get(SETTINGS.get("theme", "light"), THEMES["light"])


STATUS_ICON_MAP = {"ok": "status_ok", "warn": "status_warn", "fail": "status_fail"}


def status_text(status):
    return t(STATUS_ICON_MAP.get(status, status))


# ---------------------------------------------------------------- helpers

def is_admin():
    try:
        return bool(ctypes.windll.shell32.IsUserAnAdmin())  # type: ignore[attr-defined]
    except Exception:
        return False


def _decode(data):
    if not data:
        return ""
    if isinstance(data, str):
        return data
    for enc in ("utf-8", "cp866", "cp1251"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return data.decode("cp866", "replace")


def run_cmd(args, timeout=30):
    """Run a console command quietly, return (returncode, stdout+stderr)."""
    try:
        p = subprocess.run(
            args,
            capture_output=True,
            timeout=timeout,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        out = _decode(p.stdout) + _decode(p.stderr)
        return p.returncode, out.strip()
    except FileNotFoundError:
        return -1, "Command not found: " + " ".join(args[:1])
    except subprocess.TimeoutExpired:
        return -2, "Command timed out."
    except Exception as e:
        return -3, str(e)


def ping_host(host, count=4, timeout_ms=2000):
    rc, out = run_cmd(["ping", "-n", str(count), "-w", str(timeout_ms), host], timeout=count * 3 + 10)
    result = {"ok": False, "sent": count, "recv": 0, "lost_pct": 100,
              "avg_ms": None, "min_ms": None, "max_ms": None, "raw": out}
    m = re.search(r"(?:Отправлено|Sent)\s*=\s*(\d+).*?(?:Получено|Received)\s*=\s*(\d+).*?(?:Потеряно|Lost)\s*=\s*(\d+)\s*\((\d+)\s*%", out, re.I | re.S)
    if m:
        result["sent"] = int(m.group(1))
        result["recv"] = int(m.group(2))
        result["lost_pct"] = int(m.group(4))
    m = re.search(r"(?:Минимальное|Minimum)\s*=\s*(\d+)", out, re.I)
    if m:
        result["min_ms"] = int(m.group(1))
    m = re.search(r"(?:Максимальное|Maximum)\s*=\s*(\d+)", out, re.I)
    if m:
        result["max_ms"] = int(m.group(1))
    m = re.search(r"(?:Среднее|Average)\s*=\s*(\d+)", out, re.I)
    if m:
        result["avg_ms"] = int(m.group(1))
    result["ok"] = result["recv"] > 0
    return result


def resolve(host, timeout=5):
    old = socket.getdefaulttimeout()
    socket.setdefaulttimeout(timeout)
    try:
        t0 = time.time()
        infos = socket.getaddrinfo(host, 443, proto=socket.IPPROTO_TCP)
        ms = (time.time() - t0) * 1000
        ips = sorted({i[4][0] for i in infos})
        return True, ips, ms
    except Exception as e:
        return False, [str(e)], None
    finally:
        socket.setdefaulttimeout(old)


def tcp_probe(host, port, timeout=4):
    t0 = time.time()
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True, (time.time() - t0) * 1000
    except Exception as e:
        return False, None


def http_probe(url, timeout=8):
    req = urllib.request.Request(url, headers={"User-Agent": "NetDiagnostics/2.0"})
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            body = r.read(4096)
            return r.status, (time.time() - t0) * 1000, len(body)
    except urllib.error.HTTPError as e:
        return e.code, (time.time() - t0) * 1000, 0
    except Exception as e:
        return None, None, str(e)


IPV4_RE = re.compile(r"(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})")


def get_ipconfig():
    """Parse `ipconfig /all` (RU or EN) into a list of adapter dicts."""
    rc, out = run_cmd(["ipconfig", "/all"], timeout=20)
    adapters = []
    current = None
    dns_continuation = False
    for raw_line in out.splitlines():
        line = raw_line.rstrip()
        stripped = line.strip()
        if not stripped:
            dns_continuation = False
            continue
        if raw_line and not raw_line[0].isspace() and stripped.endswith(":"):
            low = stripped.lower()
            if "windows" in low or "настройка" in low:
                current = None
                dns_continuation = False
                continue
            current = {"name": stripped[:-1].strip(), "description": "", "ips": [], "masks": [],
                       "gateways": [], "dns": [], "media_state": "", "raw": ""}
            adapters.append(current)
            dns_continuation = False
            continue
        if current is None:
            continue
        dns_after = False
        if ":" in line:
            label, _, value = line.partition(":")
            label = label.strip(" .\t")
            value = value.strip()
            low = label.lower()
            if ("маска" in low or "mask" in low or "subnet" in low):
                for ip in IPV4_RE.findall(value):
                    current["masks"].append(ip)
            elif "ipv4" in low:
                m = IPV4_RE.search(value)
                if m:
                    current["ips"].append(m.group(1))
            elif "шлюз" in low or "gateway" in low:
                for ip in IPV4_RE.findall(value):
                    current["gateways"].append(ip)
            elif "dns" in low and ("сервер" in low or "server" in low):
                for ip in IPV4_RE.findall(value):
                    current["dns"].append(ip)
                dns_after = True
            elif "описание" in low or "description" in low:
                current["description"] = value
            elif "носителя" in low or "media" in low:
                current["media_state"] = value
        elif dns_continuation:
            for ip in IPV4_RE.findall(stripped):
                current["dns"].append(ip)
            dns_after = True
        dns_continuation = dns_after
    return adapters, out


def active_adapter(adapters):
    def usable(a):
        return a["ips"] and not a["media_state"].lower().startswith(("media disconnected", "носитель отключен")) and any(not ip.startswith("169.254.") for ip in a["ips"])
    for a in adapters:
        if usable(a) and a["gateways"]:
            return a
    for a in adapters:
        if usable(a):
            return a
    for a in adapters:
        if a["ips"]:
            return a
    return None


def list_interface_names():
    rc, out = run_cmd(["netsh", "interface", "show", "interface"], timeout=20)
    names = []
    for line in out.splitlines():
        parts = re.split(r"\s{2,}", line.strip())
        if len(parts) >= 4 and not line.strip().startswith(("Запрещено", "Включено", "Disabled", "Enabled", "-", "Тип", "Type")):
            names.append(parts[-1].strip())
    if not names:
        _, out2 = run_cmd(["netsh", "interface", "ip", "show", "config"], timeout=20)
        names = re.findall(r"(?:Interface Name|Имя интерфейса)\s*:\s*(.+)", out2)
    return [n.strip() for n in names if n.strip()]


def public_ip():
    for url in ("https://api.ipify.org?format=json", "https://api64.ipify.org?format=json"):
        try:
            with urllib.request.urlopen(url, timeout=6) as r:
                data = json.loads(r.read().decode("utf-8", "replace"))
                if data.get("ip"):
                    return data["ip"]
        except Exception:
            continue
    return None


def download_speed(megabytes=20, timeout=30, on_sample=None, max_seconds=15):
    """Measure download speed (Mbps). on_sample(instant_mbps, total_bytes) is called ~4x/sec."""
    url = "https://speed.cloudflare.com/__down?bytes=%d" % (megabytes * 1000 * 1000)
    req = urllib.request.Request(url, headers={"User-Agent": "NetDiagnostics/2.0"})
    t0 = time.time()
    total = 0
    window_start = time.time()
    window_bytes = 0
    samples = []
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            while True:
                chunk = r.read(65536)
                if not chunk:
                    break
                total += len(chunk)
                window_bytes += len(chunk)
                now = time.time()
                dt = now - window_start
                if on_sample is not None and dt >= 0.25:
                    inst = window_bytes * 8 / dt / 1_000_000
                    samples.append(inst)
                    try:
                        on_sample(inst, total)
                    except Exception:
                        pass
                    window_start = now
                    window_bytes = 0
                if now - t0 > max_seconds:
                    break
        sec = max(time.time() - t0, 0.001)
        if on_sample is not None and window_bytes and time.time() - window_start >= 0.05:
            inst = window_bytes * 8 / max(time.time() - window_start, 0.001) / 1_000_000
            samples.append(inst)
            try:
                on_sample(inst, total)
            except Exception:
                pass
        return {"ok": True, "mbps": total * 8 / sec / 1_000_000, "bytes": total, "sec": sec, "samples": samples}
    except Exception as e:
        return {"ok": False, "error": str(e), "bytes": total, "samples": samples}


# ---------------------------------------------------------------- diagnostics

class Check:
    def __init__(self, name, status, detail):
        self.name, self.status, self.detail = name, status, detail


def _ping_detail(p):
    if p["avg_ms"] is None:
        return t("ping_detail", avg=0, min=0, max=0, lost=p["lost_pct"], recv=p["recv"], sent=p["sent"])
    return t("ping_detail", avg=p["avg_ms"], min=p["min_ms"], max=p["max_ms"],
             lost=p["lost_pct"], recv=p["recv"], sent=p["sent"])


def run_diagnostics(on_progress=None):
    def log(msg):
        if on_progress:
            on_progress(msg)

    checks = []
    info = {}

    log(t("progress_adapters"))
    adapters, _raw = get_ipconfig()
    info["adapters"] = adapters
    adapter = active_adapter(adapters)
    info["active_adapter"] = adapter

    if not adapters:
        checks.append(Check(t("check_adapters"), "fail", t("adapters_not_found")))
        return checks, info

    if adapter is None:
        checks.append(Check(t("check_adapters"), "fail", t("no_adapter_ip")))
    else:
        apipa = all(ip.startswith("169.254.") for ip in adapter["ips"])
        if apipa:
            checks.append(Check(t("check_adapters"), "fail", t("apipa_only", name=adapter["name"])))
        else:
            checks.append(Check(t("check_adapters"), "ok", t("adapter_ok", name=adapter["name"], ips=", ".join(adapter["ips"]))))

    gateway = adapter["gateways"][0] if adapter and adapter["gateways"] else None
    info["gateway"] = gateway
    info["dns_servers"] = adapter["dns"] if adapter else []

    if gateway:
        log(t("progress_gateway", host=gateway))
        p = ping_host(gateway, count=4)
        info["gateway_ping"] = p
        if p["ok"] and p["lost_pct"] == 0:
            checks.append(Check(t("gateway_name", host=gateway), "ok", _ping_detail(p)))
        elif p["ok"]:
            checks.append(Check(t("gateway_name", host=gateway), "warn", t("packet_loss", detail=_ping_detail(p))))
        else:
            checks.append(Check(t("gateway_name", host=gateway), "fail", t("gateway_no_response")))
    else:
        checks.append(Check(t("default_gateway"), "warn", t("gateway_not_set")))

    log(t("progress_dns"))
    ok, ips, ms = resolve("www.google.com")
    info["dns_resolve"] = (ok, ips, ms)
    if ok:
        checks.append(Check(t("dns_name"), "ok", t("dns_ok", ip=ips[0], ms=ms)))
    else:
        checks.append(Check(t("dns_name"), "fail", t("dns_fail")))

    log(t("progress_internet"))
    p = ping_host("8.8.8.8", count=4)
    info["internet_ping"] = p
    if p["ok"] and p["lost_pct"] == 0:
        checks.append(Check(t("internet_name"), "ok", _ping_detail(p)))
    elif p["ok"]:
        checks.append(Check(t("internet_name"), "warn", t("internet_loss", detail=_ping_detail(p))))
    else:
        checks.append(Check(t("internet_name"), "warn", t("internet_no_ping")))

    log(t("progress_http"))
    code, ms2, _ = http_probe("https://www.google.com/generate_204")
    info["http"] = (code, ms2)
    if code and 200 <= code < 400:
        checks.append(Check(t("http_name"), "ok", t("http_ok", code=code, ms=ms2)))
    elif code:
        checks.append(Check(t("http_name"), "warn", t("http_unexpected", code=code)))
    else:
        checks.append(Check(t("http_name"), "fail", t("http_fail")))

    log(t("progress_public"))
    pip = public_ip() if code else None
    info["public_ip"] = pip
    if pip:
        checks.append(Check(t("public_ip_name"), "ok", pip))
    elif code:
        checks.append(Check(t("public_ip_name"), "warn", t("public_ip_fail")))

    if info["dns_servers"]:
        bad = [d for d in info["dns_servers"] if d in ("0.0.0.0",)]
        if bad:
            checks.append(Check(t("dns_servers_name"), "warn", t("dns_strange", list=", ".join(info["dns_servers"]))))
        else:
            checks.append(Check(t("dns_servers_name"), "ok", ", ".join(info["dns_servers"])))

    return checks, info


# ---------------------------------------------------------------- fixes

def fix_flush_dns():
    return run_cmd(["ipconfig", "/flushdns"])


def fix_release_renew():
    rc1, out1 = run_cmd(["ipconfig", "/release"], timeout=30)
    time.sleep(1)
    rc2, out2 = run_cmd(["ipconfig", "/renew"], timeout=60)
    return (rc2, (out1 + "\n\n" + out2).strip())


def fix_winsock_reset():
    return run_cmd(["netsh", "winsock", "reset"])


def fix_ip_reset():
    return run_cmd(["netsh", "int", "ip", "reset"])


def fix_proxy_reset():
    rc1, out1 = run_cmd(["netsh", "winhttp", "reset", "proxy"])
    return rc1, out1


def fix_set_dns(dns_list):
    names = list_interface_names()
    if not names:
        return -1, t("interfaces_error")
    logs = []
    rc_all = 0
    for name in names:
        rc, out = run_cmd(["netsh", "interface", "ip", "set", "dns", f'name="{name}"', "static", dns_list[0], "primary"])
        logs.append(t("fix_code_line", name=name, dns=dns_list[0], code=rc))
        rc_all = rc_all or rc
        for i, d in enumerate(dns_list[1:], start=2):
            rc, out = run_cmd(["netsh", "interface", "ip", "add", "dns", f'name="{name}"', d, f"index={i}"])
            logs.append(t("fix_code_line", name=name, dns=d, code=rc))
    return rc_all, "\n".join(logs)


def fix_dns_dhcp():
    names = list_interface_names()
    if not names:
        return -1, t("interfaces_error")
    logs, rc_all = [], 0
    for name in names:
        rc, out = run_cmd(["netsh", "interface", "ip", "set", "dns", f'name="{name}"', "dhcp"])
        logs.append(t("fix_code_line", name=name, dns=t("dns_auto_note"), code=rc))
        rc_all = rc_all or rc
    return rc_all, "\n".join(logs)


def fix_restart_adapter(name):
    rc1, out1 = run_cmd(["netsh", "interface", "set", "interface", f'name="{name}"', "admin=DISABLED"], timeout=30)
    time.sleep(2)
    rc2, out2 = run_cmd(["netsh", "interface", "set", "interface", f'name="{name}"', "admin=ENABLED"], timeout=30)
    return rc2, (out1 + "\n" + out2).strip()


# key, label_key, needs_admin, confirm_key, function
FIXES = [
    ("flushdns", "fix_flushdns", False, "fix_flushdns_confirm", fix_flush_dns),
    ("renew", "fix_renew", True, "fix_renew_confirm", fix_release_renew),
    ("proxy", "fix_proxy", True, "fix_proxy_confirm", fix_proxy_reset),
    ("dns_google", "fix_dns_google", True, "fix_dns_google_confirm", lambda: fix_set_dns(["8.8.8.8", "1.1.1.1"])),
    ("dns_dhcp", "fix_dns_dhcp", True, "fix_dns_dhcp_confirm", fix_dns_dhcp),
    ("winsock", "fix_winsock", True, "fix_winsock_confirm", fix_winsock_reset),
    ("ipreset", "fix_ipreset", True, "fix_ipreset_confirm", fix_ip_reset),
]



# ---------------------------------------------------------------- devices & processes

MAC_VENDORS = {
    "50:FF:20": "Xiaomi", "28:6C:07": "Xiaomi", "64:CC:2E": "Xiaomi",
    "8C:3B:AD": "Apple", "3C:15:C2": "Apple", "F4:5C:89": "Apple", "A4:83:E7": "Apple",
    "00:1B:63": "Apple", "DC:A9:04": "Apple",
    "00:50:F2": "Microsoft", "7C:1C:4C": "Microsoft", "28:18:78": "Microsoft",
    "F8:0C:FB": "Samsung", "00:1E:7B": "Samsung", "5C:63:BF": "Samsung", "94:76:C6": "Samsung",
    "F0:25:B7": "Samsung", "6C:9B:ED": "Samsung",
    "00:1A:11": "Google", "F4:F5:D8": "Google", "54:60:09": "Google",
    "00:26:2D": "Intel", "8C:AE:4C": "Intel", "A4:C3:F0": "Intel", "00:1B:21": "Intel",
    "00:0C:29": "VMware", "00:05:69": "VMware", "00:0F:4B": "VMware",
    "08:00:27": "VirtualBox", "00:15:5D": "Microsoft Hyper-V",
    "B8:27:EB": "Raspberry Pi", "DC:A6:32": "Raspberry Pi", "28:CD:C1": "Raspberry Pi",
    "00:E0:4C": "Realtek", "52:54:00": "QEMU/libvirt", "00:16:3E": "Xen",
    "00:11:32": "ASUSTek", "00:1F:C6": "ASUSTek", "2C:4D:54": "ASUSTek",
    "00:1E:8C": "ASUSTek", "0C:9D:92": "ASUSTek",
    "F8:32:E4": "ASUSTek", "04:D4:C4": "ASUSTek", "1C:87:2C": "ASUSTek",
    "C8:5B:76": "ASUSTek", "88:D7:F6": "ASUSTek",
    "00:26:18": "ASUSTek", "9C:5C:8E": "ASUSTek",
    "00:1F:D0": "ASUSTek", "00:23:AE": "ASUSTek",
    "C0:3F:D5": "TP-Link", "C4:E9:84": "TP-Link", "E8:94:F6": "TP-Link",
    "50:C7:BF": "TP-Link", "00:0A:EB": "TP-Link", "14:CC:20": "TP-Link",
    "AC:84:C6": "TP-Link", "F4:83:CD": "TP-Link", "EC:08:6B": "TP-Link",
    "98:25:4A": "TP-Link", "B0:4E:26": "TP-Link", "A4:2B:B3": "TP-Link",
    "60:3D:2B": "TP-Link", "C8:3A:35": "TP-Link", "E4:30:22": "TP-Link",
    "34:96:72": "TP-Link", "50:46:D6": "TP-Link", "F0:FE:6B": "TP-Link",
    "00:60:64": "TP-Link", "00:02:6F": "TP-Link",
    "00:E0:2B": "D-Link", "C8:D3:FF": "D-Link", "1C:7E:E5": "D-Link",
    "AC:F2:3C": "D-Link", "B0:B9:8A": "D-Link",
    "00:13:46": "D-Link", "00:17:9A": "D-Link",
    "00:18:82": "Cisco", "00:1B:2A": "Cisco", "00:24:C4": "Cisco",
    "00:0A:41": "Cisco", "00:1A:2F": "Cisco",
    "00:0E:9B": "Netgear", "A0:40:A0": "Netgear", "E4:F4:C7": "Netgear",
    "9C:3D:CF": "Netgear", "C4:3D:C7": "Netgear", "00:1C:DF": "Netgear",
    "64:16:F0": "Netgear", "A4:7D:52": "Netgear",
    "00:1B:2B": "Linksys", "00:14:BF": "Linksys", "60:89:B6": "Linksys",
    "F4:CA:E5": "Linksys", "00:21:29": "Linksys",
    "00:1D:70": "Huawei", "00:66:4B": "Huawei", "28:31:52": "Huawei",
    "48:8F:5A": "Huawei", "6C:70:9F": "Huawei", "80:FA:5B": "Huawei",
    "A8:93:4A": "Honor", "E4:32:AD": "Honor",
    "00:22:BB": "ZTE", "C0:A5:DD": "ZTE", "00:23:CD": "ZTE",
    "48:D2:4D": "ZTE", "B4:0B:67": "ZTE",
    "00:1E:10": "Ubiquiti", "24:A4:3C": "Ubiquiti", "80:2A:A8": "Ubiquiti",
    "F0:9F:C2": "Ubiquiti", "FC:EC:DA": "Ubiquiti", "68:D7:9A": "Ubiquiti",
    "00:15:6D": "Ubiquiti", "04:18:D6": "Ubiquiti", "24:5A:5E": "Ubiquiti",
    "AC:63:BE": "Ubiquiti", "74:83:C2": "Ubiquiti",
    "00:1E:67": "MikroTik", "DC:2C:6E": "MikroTik", "B8:69:F4": "MikroTik",
    "64:D1:54": "MikroTik", "00:0C:42": "MikroTik",
    "00:11:25": "Hewlett Packard", "00:1C:C4": "Hewlett Packard", "00:21:5A": "Hewlett Packard",
    "3C:D9:2B": "Hewlett Packard", "B4:B5:2F": "Hewlett Packard", "00:23:7D": "Hewlett Packard",
    "00:26:55": "Hewlett Packard", "00:1E:0B": "Hewlett Packard", "00:1F:29": "Hewlett Packard",
    "F8:BB:EC": "Dell", "00:14:22": "Dell", "00:1A:A0": "Dell",
    "00:21:70": "Dell", "00:22:19": "Dell", "00:23:AE": "Dell",
    "00:24:E8": "Dell", "00:25:64": "Dell", "00:26:B9": "Dell",
    "00:1C:23": "Dell", "00:1D:09": "Dell", "00:1E:4F": "Dell",
    "00:1F:D6": "Dell", "00:21:9B": "Dell", "00:22:D6": "Dell",
    "18:A9:05": "Lenovo", "5C:51:4F": "Lenovo", "28:D2:44": "Lenovo",
    "00:23:14": "Lenovo", "54:EE:75": "Lenovo", "E0:69:95": "Lenovo",
    "8C:16:45": "Lenovo", "00:0A:F5": "Lenovo", "00:17:42": "Lenovo",
    "98:FA:E3": "Lenovo", "F0:1F:AF": "Lenovo",
    "00:1B:FC": "LG", "F8:9D:AE": "LG", "00:1C:62": "LG",
    "10:3D:1E": "LG", "4C:BB:44": "LG", "E8:3A:12": "LG",
    "00:1A:A9": "Nintendo", "58:BC:27": "Nintendo", "98:B6:E9": "Nintendo",
    "E8:4E:07": "Nintendo", "04:03:D6": "Nintendo",
    "00:1D:0D": "Sony", "00:1E:0A": "Sony", "00:24:81": "Sony PlayStation",
    "A8:37:65": "Sony", "28:0D:FC": "Sony", "00:04:9F": "Sony",
    "A4:4B:ED": "Sony", "AC:9B:0A": "Sony",
    "00:04:1F": "Sony", "00:13:15": "Sony",
    "00:03:32": "Sony", "00:19:C5": "Sony",
    "00:0F:33": "Sony", "00:11:F6": "Sony",
    "60:36:9A": "Sony", "74:7E:F4": "Sony",
    "00:20:20": "Sony", "00:24:40": "Sony",
    "00:04:0F": "Sony", "00:1D:0C": "Sony",
}


def mac_vendor(mac):
    if not mac or mac == "—":
        return "—"
    clean = mac.upper().replace("-", ":")
    for prefix, name in MAC_VENDORS.items():
        if clean.startswith(prefix):
            return name
    return "—"


def parse_arp_table(text):
    """Return {ip: mac} from `arp -a` output (RU or EN)."""
    entries = {}
    for line in text.splitlines():
        m = re.search(r"(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})\s+([0-9a-fA-F]{2}(?:[-:][0-9a-fA-F]{2}){5})", line)
        if m:
            ip = m.group(1)
            if ip.startswith(("224.", "239.", "255.")):
                continue
            entries[ip] = m.group(2).upper().replace("-", ":")
    return entries


def ping_one(ip):
    """Ping once, return (ok, ms or None)."""
    rc, out = run_cmd(["ping", "-n", "1", "-w", "700", ip], timeout=5)
    if rc != 0:
        return False, None
    m = re.search(r"(?:time|время)\s*[=<]\s*(\d+)\s*(?:ms|мс|мс\.)", out, re.I)
    ms = float(m.group(1)) if m else None
    low = out.lower()
    if "ttl=" in low or "ttl =" in low:
        m2 = re.search(r"(?:t\s*i\s*m\s*e|время)\s*[=<]\s*(\d+)", out, re.I)
        return True, (float(m2.group(1)) if m2 else ms)
    return False, None


def hostname_of(ip):
    try:
        old = socket.getdefaulttimeout()
        socket.setdefaulttimeout(1.5)
        try:
            name = socket.gethostbyaddr(ip)[0]
        finally:
            socket.setdefaulttimeout(old)
        if name and name != ip:
            return name
    except Exception:
        pass
    return "—"


def own_subnet():
    """Return (network, own_ip, gateway) for the active adapter, or (None, None, None)."""
    try:
        adapters, _ = get_ipconfig()
    except Exception:
        return None, None, None
    adapter = active_adapter(adapters)
    if not adapter or not adapter.get("ips"):
        return None, None, None
    own = adapter["ips"][0]
    mask = adapter["masks"][0] if adapter.get("masks") else "255.255.255.0"
    try:
        net = ipaddress.IPv4Network(f"{own}/{mask}", strict=False)
    except Exception:
        return None, own, (adapter["gateways"][0] if adapter.get("gateways") else None)
    # Keep scans sane on large subnets.
    if net.num_addresses > 1024:
        net = ipaddress.IPv4Network(f"{own}/24", strict=False)
    gateway = adapter["gateways"][0] if adapter.get("gateways") else None
    return net, own, gateway


def scan_network(on_found=None, workers=32):
    """Scan the local subnet. Returns (network_str, devices list)."""
    net, own, gateway = own_subnet()
    if net is None:
        raise ValueError("no_subnet")
    hosts = [str(h) for h in net.hosts()]
    found = {}

    def probe(ip):
        ok, ms = ping_one(ip)
        if ok:
            found[ip] = ms
        return ip, ok, ms

    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        for fut in concurrent.futures.as_completed([ex.submit(probe, ip) for ip in hosts]):
            try:
                ip, ok, ms = fut.result()
            except Exception:
                continue
            if ok and on_found is not None:
                try:
                    on_found(ip, ms)
                except Exception:
                    pass
    _, arp_out = run_cmd(["arp", "-a"], timeout=15)
    arp_map = parse_arp_table(arp_out)
    devices = []
    for ip in sorted(found, key=lambda x: [int(o) for o in x.split(".")]):
        if ip == own:
            role = "self"
        elif gateway and ip == gateway:
            role = "router"
        else:
            role = "device"
        devices.append({
            "ip": ip,
            "mac": arp_map.get(ip, "—"),
            "vendor": mac_vendor(arp_map.get(ip, "—")),
            "host": hostname_of(ip),
            "ms": found[ip],
            "role": role,
        })
    return str(net), devices


CRITICAL_PROCESSES = {
    "system", "system idle process", "registry", "memory compression",
    "smss.exe", "csrss.exe", "wininit.exe", "winlogon.exe", "services.exe",
    "lsass.exe", "lsm.exe", "svchost.exe", "fontdrvhost.exe", "dwm.exe",
    "spoolsv.exe", "searchindexer.exe", "searchprotocolhost.exe",
    "searchfilterhost.exe", "wmiprvse.exe", "trustedinstaller.exe",
    "vssvc.exe", "msmpeng.exe", "nissrv.exe", "securityhealthservice.exe",
    "sihost.exe", "taskhostw.exe", "taskhost.exe", "taskhostex.exe",
    "runtimebroker.exe", "ctfmon.exe", "conhost.exe", "audiodg.exe",
    "wuauclt.exe", "tiworker.exe", "poqexec.exe", "smartscreen.exe",
    "fsavailux.exe", "mpcmdrun.exe", "nsppexe.exe", "sedsvc.exe",
    "remsh.exe", "wudfhost.exe", "das.host.exe", "brokerplugin.exe",
    "backgroundtaskhost.exe", "applicationframehost.exe", "shellexperiencehost.exe",
    "startmenuexperiencehost.exe", "textinputhost.exe", "searchhost.exe",
    "widgets.exe", "widgetservice.exe", "phoneexperiencehost.exe",
    "systemsettingsadminflows.exe", "smartscreen.exe",
    "lsaiso.exe", "ngcsvc.exe", "ngciso.exe", "lsalso.exe",
    "credentialenrollmentmanager.exe", "bioiso.exe", "vsmol.exe",
    "secure system", "idle", "system", "idle process", "registry",
    "memory compression", "memory compression.exe", "msmpeng.exe", "nissrv.exe",
    "securityhealthservice.exe", "sihost.exe", "taskhostw.exe",
}


def process_importance(name, path, pid):
    low = (name or "").lower().strip()
    core = low.split("#")[0].strip()
    if core in ("idle", "system"):
        low = core
    else:
        low = core if core.endswith(".exe") else core + ".exe"
    p = (path or "").lower()
    try:
        pid_i = int(pid)
    except Exception:
        pid_i = -1
    if pid_i <= 4 or low in CRITICAL_PROCESSES:
        return "critical"
    if "\\windows\\system32\\" in p or "\\windows\\syswow64\\" in p:
        return "system"
    if "\\windows\\" in p:
        return "system"
    if not p:
        return "unknown"
    return "program"


def _netstat_pids():
    """Return {pid: connection_count} from `netstat -ano`."""
    counts = {}
    rc, out = run_cmd(["netstat", "-ano"], timeout=20)
    for line in out.splitlines():
        parts = line.split()
        if len(parts) < 5:
            continue
        try:
            pid = int(parts[-1])
        except Exception:
            continue
        counts[pid] = counts.get(pid, 0) + 1
    return counts


def _num(v):
    try:
        return float(str(v).replace(",", "."))
    except Exception:
        return 0.0


def _int(v):
    try:
        return int(float(str(v).replace(",", ".")))
    except Exception:
        return 0


def get_processes():
    """Read processes via PowerShell CIM counters; return list of dicts sorted by RAM desc."""
    script = (
        "$ErrorActionPreference='SilentlyContinue';"
        "$procs = Get-CimInstance Win32_PerfFormattedData_PerfProc_Process;"
        "$meta = @{};"
        "Get-CimInstance Win32_Process | ForEach-Object { $meta[[int]$_.ProcessId] = $_ };"
        "$rows = foreach ($p in $procs) {"
        " $m = $meta[[int]$p.IDProcess];"
        " [PSCustomObject]@{"
        "  Name = [string]$p.Name;"
        "  PID = [int]$p.IDProcess;"
        "  CPU = [double]$p.PercentProcessorTime;"
        "  RAM = [double]$p.WorkingSetPrivate;"
        "  Read = [double]$p.IOReadBytesPersec;"
        "  Write = [double]$p.IOWriteBytesPersec;"
        "  Path = if ($m) { [string]$m.ExecutablePath } else { '' }"
        " }"
        "};"
        "$rows | Sort-Object RAM -Descending | ConvertTo-Csv -NoTypeInformation"
    )
    rc, out = run_cmd(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script], timeout=40)
    procs = []
    if out and "Name" in out.splitlines()[0]:
        try:
            reader = csv.DictReader(io.StringIO(out))
            for row in reader:
                name = (row.get("Name") or "").strip()
                if not name or name.lower() == "_total":
                    continue
                procs.append({
                    "name": name,
                    "pid": _int(row.get("PID")),
                    "cpu": _num(row.get("CPU")),
                    "ram_mb": _num(row.get("RAM")) / 1048576.0,
                    "read_mb": _num(row.get("Read")) / 1048576.0,
                    "write_mb": _num(row.get("Write")) / 1048576.0,
                    "path": (row.get("Path") or "").strip(),
                })
        except Exception:
            procs = []
    if not procs:
        # Fallback: basic process list without CPU/disk counters.
        script2 = (
            "$ErrorActionPreference='SilentlyContinue';"
            "Get-CimInstance Win32_Process | Select-Object Name,ProcessId,WorkingSetSize,ExecutablePath"
            " | Sort-Object WorkingSetSize -Descending | ConvertTo-Csv -NoTypeInformation"
        )
        rc2, out2 = run_cmd(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script2], timeout=40)
        if out2 and "Name" in out2.splitlines()[0]:
            try:
                reader = csv.DictReader(io.StringIO(out2))
                for row in reader:
                    name = (row.get("Name") or "").strip()
                    if not name:
                        continue
                    procs.append({
                        "name": name,
                        "pid": _int(row.get("ProcessId")),
                        "cpu": 0.0,
                        "ram_mb": _num(row.get("WorkingSetSize")) / 1048576.0,
                        "read_mb": 0.0,
                        "write_mb": 0.0,
                        "path": (row.get("ExecutablePath") or "").strip(),
                    })
            except Exception:
                pass
    conn_counts = _netstat_pids()
    for pr in procs:
        pr["conns"] = conn_counts.get(pr["pid"], 0)
        pr["importance"] = process_importance(pr["name"], pr.get("path", ""), pr["pid"])
    procs.sort(key=lambda x: x.get("ram_mb", 0), reverse=True)
    return procs


TRUSTED_PATH_PARTS = (
    "\\windows\\system32\\", "\\windows\\syswow64\\", "\\windows\\",
    "\\program files\\", "\\program files (x86)\\",
    "\\programdata\\", "\\appdata\\local\\programs\\",
    "\\appdata\\local\\microsoft\\", "\\appdata\\roaming\\microsoft\\",
    "\\appdata\\local\\", "\\appdata\\roaming\\",
)
SUSPICIOUS_PATH_PARTS = (
    "\\downloads\\", "\\desktop\\", "\\temp\\", "\\tmp\\",
    "\\users\\public\\", "\\appdata\\local\\temp\\",
)
KNOWN_GOOD_NAMES = {
    "chrome.exe", "msedge.exe", "firefox.exe", "opera.exe", "brave.exe",
    "steam.exe", "discord.exe", "telegram.exe", "whatsapp.exe",
    "svchost.exe", "searchindexer.exe", "spoolsv.exe", "msmpeng.exe",
    "cloudflare warp.exe", "warp-svc.exe", "warp.exe", "tailscale.exe",
    "code.exe", "cursor.exe", "spotify.exe", "zoom.exe", "teams.exe",
    "epicgameslauncher.exe", "epicwebhelper.exe",
    "skype.exe", "outlook.exe", "thunderbird.exe", "utorrent.exe", "utorrentclients.exe",
    "qbittorrent.exe", "freebuff.exe", "max.exe",
}


def _clean_proc_name(name):
    low = (name or "").lower().strip().split("#")[0].strip()
    return low if low.endswith(".exe") else low + ".exe"


def _is_private_ip(ip):
    if not ip:
        return True
    if ip in ("0.0.0.0", "::", "[::]"):
        return True
    try:
        return ipaddress.ip_address(ip.strip("[]")).is_private
    except Exception:
        return ip.startswith(("127.", "192.168.", "10.", "172.16.", "172.17.", "172.18.",
                              "172.19.", "172.2", "172.30.", "172.31.", "::1", "fe80:"))


def get_network_connections():
    """Parse `netstat -ano` into {pid: {total, external, listening, remotes:[...]}}."""
    info = {}
    rc, out = run_cmd(["netstat", "-ano"], timeout=20)
    for line in out.splitlines():
        parts = line.split()
        if len(parts) < 4:
            continue
        proto = parts[0].upper()
        if proto not in ("TCP", "UDP"):
            continue
        try:
            pid = int(parts[-1])
        except Exception:
            continue
        if pid <= 0:
            continue
        entry = info.setdefault(pid, {"total": 0, "external": 0, "listening": 0, "remotes": []})
        entry["total"] += 1
        remote = ""
        state = ""
        if proto == "TCP" and len(parts) >= 5:
            remote = parts[2]
            state = parts[3].upper()
            if state == "LISTENING":
                entry["listening"] += 1
                continue
        elif proto == "UDP" and len(parts) >= 4:
            remote = parts[2] if len(parts) > 2 else ""
        # remote is ip:port (IPv6 in [..]:port)
        rip = remote
        if remote.startswith("["):
            m = re.match(r"\[(.*)\]:\d+$", remote)
            rip = m.group(1) if m else remote
        elif ":" in remote:
            rip = remote.rsplit(":", 1)[0]
        rip = rip.strip()
        if rip and rip not in ("0.0.0.0", "::", "*") and not _is_private_ip(rip):
            entry["external"] += 1
            if len(entry["remotes"]) < 4 and rip not in entry["remotes"]:
                entry["remotes"].append(rip)
    return info


def internet_verdict(name, path, importance, external, listening, rx_kbps, tx_kbps, conns):
    """Return (verdict, reasons-tuple) where verdict is ok/watch/danger."""
    reasons = []
    low_name = _clean_proc_name(name)
    p = (path or "").lower()
    total_kbps = max(rx_kbps or 0.0, 0.0) + max(tx_kbps or 0.0, 0.0)
    trusted_path = any(part in p for part in TRUSTED_PATH_PARTS)
    suspicious_path = any(part in p for part in SUSPICIOUS_PATH_PARTS)
    known_good = low_name in KNOWN_GOOD_NAMES

    if not p and importance not in ("critical", "system"):
        reasons.append("no_path")
    elif suspicious_path and not trusted_path:
        reasons.append("bad_folder")
    if total_kbps > 20000:
        reasons.append("huge_traffic")
    if (external or 0) >= 8 and not known_good and not trusted_path:
        reasons.append("many_external")

    if "bad_folder" in reasons or "huge_traffic" in reasons:
        return "danger", tuple(reasons)
    if "no_path" in reasons or "many_external" in reasons:
        return "watch", tuple(reasons)
    if importance == "unknown" and not known_good:
        return "watch", tuple(reasons + ["unknown_importance"])
    return "ok", tuple(reasons)


def get_internet_processes(sample_seconds=2.0):
    """Processes that use the internet now, with traffic over one short interval.

    Traffic comes from the per-process I/O counters (bytes/sec) read twice:
    the second read minus the first, divided by the interval. External and
    listening connection counts come from netstat.
    """
    first = get_processes()
    first_by_pid = {}
    for pr in first:
        try:
            first_by_pid[int(pr.get("pid", 0))] = pr
        except Exception:
            continue
    time.sleep(max(0.5, float(sample_seconds)))
    second = get_processes()
    conns = get_network_connections()
    rows = []
    for pr in second:
        try:
            pid = int(pr.get("pid", 0))
        except Exception:
            continue
        before = first_by_pid.get(pid)
        read_delta = 0.0
        write_delta = 0.0
        if before is not None:
            read_delta = max(0.0, (pr.get("read_mb", 0.0) - before.get("read_mb", 0.0)) * 1024.0)
            write_delta = max(0.0, (pr.get("write_mb", 0.0) - before.get("write_mb", 0.0)) * 1024.0)
        # read/write MB/s in get_processes are actually rates from CIM; use the
        # current rate as KB/s if a delta cannot be derived.
        if read_delta <= 0 and write_delta <= 0:
            rx_kbps = max(0.0, pr.get("read_mb", 0.0)) * 1024.0
            tx_kbps = max(0.0, pr.get("write_mb", 0.0)) * 1024.0
        else:
            rx_kbps = read_delta / max(0.5, float(sample_seconds))
            tx_kbps = write_delta / max(0.5, float(sample_seconds))
        c = conns.get(pid, {"total": 0, "external": 0, "listening": 0, "remotes": []})
        total_kbps = rx_kbps + tx_kbps
        if pid == os.getpid():
            continue
        if c.get("total", 0) <= 0 and total_kbps < 1.0:
            continue
        verdict, reasons = internet_verdict(
            pr.get("name", ""), pr.get("path", ""), pr.get("importance", "unknown"),
            c.get("external", 0), c.get("listening", 0), rx_kbps, tx_kbps, c.get("total", 0))
        rows.append({
            "name": pr.get("name", ""), "pid": pid, "path": pr.get("path", ""),
            "importance": pr.get("importance", "unknown"), "cpu": pr.get("cpu", 0.0),
            "ram_mb": pr.get("ram_mb", 0.0),
            "conns": c.get("total", 0), "external": c.get("external", 0),
            "listening": c.get("listening", 0), "remotes": c.get("remotes", []),
            "rx_kbps": rx_kbps, "tx_kbps": tx_kbps, "total_kbps": total_kbps,
            "verdict": verdict, "reasons": reasons,
        })
    rows.sort(key=lambda x: ({"danger": 0, "watch": 1, "ok": 2}.get(x.get("verdict"), 3),
                             -x.get("total_kbps", 0), -x.get("external", 0)))
    return rows



# ---------------------------------------------------------------- GUI



def _arc_points(x1, y1, x2, y2, r):
    import math
    pts = []
    for cx, cy, start in ((x2 - r, y1 + r, -90), (x2 - r, y2 - r, 0), (x1 + r, y2 - r, 90), (x1 + r, y1 + r, 180)):
        for i in range(5):
            a = math.radians(start + i * 22.5)
            pts.append(cx + r * math.cos(a))
            pts.append(cy + r * math.sin(a))
    return pts


class RoundedButton(tk.Canvas):
    """Slightly rounded button drawn on a Canvas (radius ~8 px)."""

    def __init__(self, parent, text="", command=None, accent=False, shape="rounded",
                 width=None, height=None, canvas_bg=None, bg_override=None, fg_override=None, bold=False):
        self._text = text
        self._command = command
        self._accent = accent
        self._shape = shape
        self._disabled = False
        self._hover = False
        self._bg_override = bg_override
        self._fg_override = fg_override
        th = theme()
        self._font = tk.font.Font(family="Segoe UI", size=11 if bold else 10, weight="bold" if bold else "normal")
        w = width if width else max(self._font.measure(text) + 36, 84)
        h = height if height else 34
        super().__init__(parent, width=w, height=h, bg=canvas_bg or th["bg"],
                         highlightthickness=0, bd=0)
        self.bind("<Configure>", self._on_configure)
        self.bind("<Button-1>", self._on_click)
        self.bind("<Enter>", lambda e: self._set_hover(True))
        self.bind("<Leave>", lambda e: self._set_hover(False))
        self.after_idle(self._draw)

    def configure(self, **kw):
        if "text" in kw:
            self._text = kw.pop("text")
        if "state" in kw:
            self._disabled = str(kw.pop("state")) == "disabled"
        if "command" in kw:
            self._command = kw.pop("command")
        if kw:
            super().configure(**kw)
        try:
            self._draw()
        except Exception:
            pass
    config = configure

    def state(self, spec=None):
        if spec is None:
            return ("disabled",) if self._disabled else ()
        try:
            items = list(spec)
        except Exception:
            items = [spec]
        if "disabled" in items:
            self._disabled = True
        if "!disabled" in items:
            self._disabled = False
        self._draw()
        return ()

    def _set_hover(self, v):
        self._hover = v
        self._draw()

    def _on_click(self, event):
        if not self._disabled and self._command:
            try:
                self._command()
            except Exception:
                pass

    def _on_configure(self, event):
        if event.width > 4 and event.height > 4:
            self._draw(event.width, event.height)

    def _draw(self, w=None, h=None):
        try:
            w = w or self.winfo_width()
            h = h or self.winfo_height()
        except Exception:
            return
        if w < 12 or h < 12:
            return
        th = theme()
        if self._disabled:
            bg, fg, border = th["button"], th["muted"], th["border"]
        elif self._bg_override:
            bg, fg, border = self._bg_override, self._fg_override or "#ffffff", self._bg_override
        elif self._accent:
            bg, fg, border = th["accent"], ("#ffffff" if SETTINGS.get("theme") == "light" else th["bg"]), th["accent"]
        elif self._hover:
            bg, fg, border = th["button_active"], th["fg"], th["accent"]
        else:
            bg, fg, border = th["button"], th["fg"], th["border"]
        try:
            self.delete("all")
            if self._shape == "oval":
                self.create_oval(2, 2, w - 2, h - 2, fill=bg, outline=border, width=1)
            else:
                r = 8
                pts = _arc_points(2, 2, w - 2, h - 2, r)
                self.create_polygon(pts, fill=bg, outline=border, width=1, smooth=True)
            self.create_text(w / 2, h / 2, text=self._text, fill=fg, font=self._font, anchor="center")
        except Exception:
            pass


def apply_theme(root):
    th = theme()
    style = ttk.Style(root)
    try:
        if "clam" in style.theme_names():
            style.theme_use("clam")
    except Exception:
        pass
    try:
        root.configure(bg=th["bg"])
    except Exception:
        pass
    style.configure(".", font=("Segoe UI", 10))
    style.configure("TFrame", background=th["bg"])
    style.configure("TLabel", background=th["bg"], foreground=th["fg"])
    style.configure("Panel.TFrame", background=th["panel"])
    style.configure("Panel.TLabel", background=th["panel"], foreground=th["fg"])
    style.configure("TLabelframe", background=th["panel"], foreground=th["fg"], bordercolor=th["border"])
    style.configure("TLabelframe.Label", background=th["panel"], foreground=th["fg"])
    style.configure("TButton", background=th["button"], foreground=th["fg"], bordercolor=th["border"], focusthickness=1, focuscolor=th["accent"], padding=(8, 4))
    style.map("TButton", background=[("active", th["button_active"]), ("disabled", th["button"])],
              foreground=[("disabled", th["muted"]), ("!disabled", th["fg"])])
    style.configure("Accent.TButton", background=th["accent"], foreground="#ffffff" if SETTINGS.get("theme") == "light" else th["bg"], bordercolor=th["accent"])
    style.configure("Treeview", background=th["panel"], foreground=th["fg"], fieldbackground=th["panel"], bordercolor=th["border"], rowheight=24)
    style.map("Treeview", background=[("selected", th["accent"])], foreground=[("selected", "#ffffff")])
    style.configure("Treeview.Heading", background=th["button"], foreground=th["fg"], bordercolor=th["border"])
    style.map("Treeview.Heading", background=[("active", th["button_active"])])
    style.configure("Vertical.TScrollbar", background=th["button"], troughcolor=th["bg"], bordercolor=th["border"], arrowcolor=th["fg"])
    style.configure("Horizontal.TScrollbar", background=th["button"], troughcolor=th["bg"], bordercolor=th["border"], arrowcolor=th["fg"])
    style.configure("TPanedwindow", background=th["bg"])
    style.configure("TCombobox", background=th["panel"], foreground=th["fg"], fieldbackground=th["panel"], bordercolor=th["border"], arrowcolor=th["fg"], padding=4)
    style.map("TCombobox", fieldbackground=[("readonly", th["panel"])], foreground=[("readonly", th["fg"])])
    return style


class App:
    def __init__(self, root):
        self.root = root
        root.title(f"{t('app_title')} v{VERSION}")
        root.geometry("1080x800")
        root.minsize(900, 560)
        self.last_checks = []
        self.last_info = {}
        self.busy = threading.Event()
        self.ping_stop = threading.Event()
        self.ping_running = False
        self.chart_points = []
        self.chart_mode = "download"  # or "ping"
        self.ping_paused = False
        self.help_win = None
        self.tools_win = None
        self.tools_cache = {}
        self.dev_win = None
        self.proc_win = None
        self.proc_auto_after = None
        self.proc_sort = "ram"
        self.proc_cache = []
        self.inet_win = None
        self.inet_cache = []
        self.inet_auto_after = None
        self.session_start = time.time()
        self.session_lost = 0
        self.session_total = 0
        self.session_outage_start = None
        self.session_longest_outage = 0.0
        self.alert_state = "ok"  # ok | down | spike
        self.alert_last_time = 0.0
        self._ping_queue = queue.Queue()
        self._ui_queue = queue.Queue()
        self.build_ui()
        # Continuous monitoring: starts by itself and runs while the window is open.
        self._poll_ping_queue()
        if not self.ping_running:
            self.start_ping_monitor()

    def _post_ui(self, fn, *args):
        """Run fn(*args) in the UI thread. Safe from worker threads even
        when Tk mainloop is not running (queue is drained by polling)."""
        try:
            self._ui_queue.put((fn, args))
        except Exception:
            pass

    def _poll_ping_queue(self):
        try:
            while True:
                fn, args = self._ui_queue.get_nowait()
                try:
                    fn(*args)
                except Exception:
                    pass
        except Exception:
            pass
        try:
            while True:
                v = self._ping_queue.get_nowait()
                self._track_session(v)
                self.chart_add_point(v)
        except Exception:
            pass
        try:
            self.root.after(150, self._poll_ping_queue)
        except Exception:
            pass

    # -- UI building ------------------------------------------------------
    def build_ui(self):
        # Preserve log content across rebuilds.
        old_log = ""
        if hasattr(self, "log_text"):
            try:
                old_log = self.log_text.get("1.0", "end")
            except Exception:
                old_log = ""
        for w in list(self.root.winfo_children()):
            w.destroy()
        apply_theme(self.root)
        self.root.title(f"{t('app_title')} v{VERSION}")

        # Top action bar
        top = ttk.Frame(self.root, padding=10)
        top.pack(fill="x")
        RoundedButton(top, text=t("run_diagnostics"), accent=True, bold=True, command=self.start_diagnostics).pack(side="left")
        RoundedButton(top, text=t("speed_test"), command=self.start_speed).pack(side="left", padx=6)
        RoundedButton(top, text=t("save_report"), command=self.save_report).pack(side="left")
        RoundedButton(top, text=t("devices_btn"), command=self.show_devices).pack(side="left", padx=6)
        RoundedButton(top, text=t("processes_btn"), command=self.show_processes).pack(side="left", padx=6)
        RoundedButton(top, text=t("internet_processes_btn"), command=self.show_internet_processes).pack(side="left", padx=6)
        RoundedButton(top, text=t("tools_btn"), command=self.show_tools).pack(side="left")
        help_btn = RoundedButton(top, text="?", shape="oval", width=36, height=36,
                                 bg_override="#c04545", fg_override="#ffffff", bold=True,
                                 command=self.show_help)
        help_btn.pack(side="right")
        self.help_btn = help_btn


        # Settings bar: language + theme
        bar = ttk.Frame(self.root, padding=(10, 0, 10, 6))
        bar.pack(fill="x")
        ttk.Label(bar, text=t("language")).pack(side="left")
        lang_names = [LANGUAGES[c] for c in LANGUAGES]
        self.lang_box = ttk.Combobox(bar, values=lang_names, state="readonly", width=16)
        self.lang_box.set(LANGUAGES[SETTINGS["lang"]])
        self.lang_box.pack(side="left", padx=(6, 14))
        self.lang_box.bind("<<ComboboxSelected>>", self.on_language_changed)

        ttk.Label(bar, text=t("theme")).pack(side="left")
        theme_names = [t(f"theme_{code}") for code in THEMES]
        self.theme_box = ttk.Combobox(bar, values=theme_names, state="readonly", width=18)
        self.theme_box.set(t(f"theme_{SETTINGS['theme']}"))
        self.theme_box.pack(side="left", padx=(6, 14))
        self.theme_box.bind("<<ComboboxSelected>>", self.on_theme_changed)
        self._theme_names = dict(zip(theme_names, THEMES.keys()))

        admin_note = t("admin_yes") if is_admin() else t("admin_no")
        self.admin_var = tk.StringVar(value=admin_note)
        ttk.Label(bar, textvariable=self.admin_var).pack(side="right")
        if not is_admin():
            RoundedButton(bar, text=t("relaunch_admin"), command=relaunch_as_admin).pack(side="right", padx=6)

        main = ttk.PanedWindow(self.root, orient="vertical")
        main.pack(fill="both", expand=True, padx=10, pady=(0, 6))

        # Results
        f1 = ttk.LabelFrame(main, text=t("results"))
        tree_frame = ttk.Frame(f1)
        tree_frame.pack(fill="both", expand=True)
        self.tree = ttk.Treeview(tree_frame, columns=("status", "detail"), show="headings", height=7)
        self.tree.heading("status", text=t("status_col"))
        self.tree.heading("detail", text=t("detail_col"))
        self.tree.column("status", width=140, stretch=False)
        self.tree.column("detail", width=680)
        sb = ttk.Scrollbar(tree_frame, orient="vertical", command=self.tree.yview)
        self.tree.configure(yscrollcommand=sb.set)
        self.tree.pack(side="left", fill="both", expand=True)
        sb.pack(side="right", fill="y")
        th = theme()
        for st, col in (("ok", th["ok"]), ("warn", th["warn"]), ("fail", th["fail"])):
            self.tree.tag_configure(st, foreground=col)
        main.add(f1, weight=3)

        # Chart
        fchart = ttk.LabelFrame(main, text=t("chart_title"))
        chart_head = ttk.Frame(fchart, padding=(8, 4))
        chart_head.pack(fill="x")
        self.chart_mode_label = ttk.Label(chart_head, text=t("chart_download"))
        self.chart_mode_label.pack(side="left")
        self.chart_stats_var = tk.StringVar(value="")
        ttk.Label(chart_head, textvariable=self.chart_stats_var).pack(side="left", padx=14)
        self.ping_btn = RoundedButton(chart_head, text=t("ping_monitor_stop") if self.ping_running else t("ping_monitor_start"), command=self.toggle_ping_monitor)
        self.ping_btn.pack(side="right")
        th = theme()
        self.chart_canvas = tk.Canvas(fchart, height=170, bg=th["chart_bg"], highlightthickness=1, highlightbackground=th["border"])
        self.chart_canvas.pack(fill="both", expand=True, padx=8, pady=(0, 4))
        self.session_var = tk.StringVar(value=t("session_empty"))
        self.session_label = ttk.Label(fchart, textvariable=self.session_var)
        self.session_label.pack(fill="x", padx=10, pady=(0, 8))
        self.chart_canvas.bind("<Configure>", lambda e: self.draw_chart())
        main.add(fchart, weight=3)

        # Fixes
        f2 = ttk.LabelFrame(main, text=t("fixes"))
        btns = ttk.Frame(f2, padding=8)
        btns.pack(fill="x")
        self.fix_buttons = {}
        for i, (key, label_key, needs_admin, confirm_key, fn) in enumerate(FIXES):
            b = RoundedButton(btns, text=t(label_key), command=lambda k=key: self.apply_fix(k))
            if needs_admin and not is_admin():
                b.state(["disabled"])
            b.grid(row=i // 3, column=i % 3, sticky="ew", padx=4, pady=3)
            self.fix_buttons[key] = b
            btns.columnconfigure(i % 3, weight=1)
        restart_btn = RoundedButton(btns, text=t("fix_restart_adapter"), command=self.restart_active)
        restart_btn.grid(row=(len(FIXES) // 3), column=0, sticky="ew", padx=4, pady=3)
        self.fix_buttons["restart"] = restart_btn
        if not is_admin():
            restart_btn.state(["disabled"])
        main.add(f2, weight=1)

        # Log
        f3 = ttk.LabelFrame(main, text=t("log_title"))
        th = theme()
        self.log_text = scrolledtext.ScrolledText(f3, height=7, wrap="word", font=("Consolas", 9),
                                                   bg=th["log_bg"], fg=th["log_fg"], insertbackground=th["fg"],
                                                   highlightthickness=1, highlightbackground=th["border"])
        self.log_text.pack(fill="both", expand=True)
        self.log_text.configure(state="disabled")
        if old_log:
            self.log_text.configure(state="normal")
            self.log_text.insert("end", old_log)
            self.log_text.configure(state="disabled")
        main.add(f3, weight=2)

        self.status_var = tk.StringVar(value=t("ready_hint"))
        ttk.Label(self.root, textvariable=self.status_var, padding=6).pack(fill="x")

        # Restore previous results (texts are in the old language if it changed — re-run to refresh)
        for c in self.last_checks:
            iid = self.tree.insert("", "end", values=(status_text(c.status), f"{c.name} — {c.detail}"))
            self.tree.item(iid, tags=(c.status,))
        self.update_chart_stats()
        self.draw_chart()

    def on_language_changed(self, event=None):
        try:
            name = self.lang_box.get()
        except Exception:
            return
        for code, display in LANGUAGES.items():
            if display == name:
                SETTINGS["lang"] = code
                break
        save_settings()
        # Stopping the ping monitor keeps the thread safe across rebuild.
        self.build_ui()

    def on_theme_changed(self, event=None):
        try:
            name = self.theme_box.get()
        except Exception:
            return
        code = self._theme_names.get(name)
        if code:
            SETTINGS["theme"] = code
        save_settings()
        self.build_ui()

    # -- logging / status -------------------------------------------------
    def log(self, msg):
        def _add():
            try:
                self.log_text.configure(state="normal")
                self.log_text.insert("end", msg + "\n")
                self.log_text.see("end")
                self.log_text.configure(state="disabled")
            except Exception:
                pass
        self._post_ui(_add)

    def set_status(self, msg):
        self._post_ui(lambda: self.status_var.set(msg))

    # -- chart ------------------------------------------------------------
    def chart_unit(self):
        return t("unit_ms") if self.chart_mode == "ping" else t("unit_mbps")

    def chart_add_point(self, value):
        try:
            v = float(value)
        except Exception:
            return
        if v < 0:
            v = 0.0
        self.chart_points.append(v)
        if len(self.chart_points) > 3600:
            self.chart_points = self.chart_points[-3600:]
        self.update_chart_stats()
        self.draw_chart()

    def chart_clear(self, mode=None):
        if mode:
            self.chart_mode = mode
        self.chart_points = []
        self.update_chart_stats()
        self.draw_chart()

    def _session_elapsed_text(self):
        secs = max(0, int(time.time() - self.session_start))
        h, rem = divmod(secs, 3600)
        m, sec = divmod(rem, 60)
        if h:
            return f"{h}:{m:02d}:{sec:02d}"
        return f"{m}:{sec:02d}"

    def _track_session(self, v):
        # Only ping samples (0 = no answer) feed the session counter.
        if self.chart_mode != "ping":
            return
        try:
            v = float(v)
        except Exception:
            return
        now = time.time()
        self.session_total += 1
        is_lost = v <= 0
        if is_lost:
            self.session_lost += 1
            if self.session_outage_start is None:
                self.session_outage_start = now
        else:
            if self.session_outage_start is not None:
                dur = now - self.session_outage_start
                if dur > self.session_longest_outage:
                    self.session_longest_outage = dur
                self.session_outage_start = None
        # Update the footer line.
        if hasattr(self, "session_var"):
            try:
                pct = "%.1f" % (100.0 * self.session_lost / self.session_total) if self.session_total else "0.0"
                outage_secs = self.session_longest_outage
                if self.session_outage_start is not None:
                    outage_secs = max(outage_secs, now - self.session_outage_start)
                om = int(outage_secs // 60)
                osec = int(outage_secs % 60)
                outage_text = f"{om}:{osec:02d}"
                good = [p for p in self.chart_points if p > 0]
                best = min(good) if good else 0.0
                worst = max(good) if good else 0.0
                self.session_var.set(t("session_stats",
                                       elapsed=self._session_elapsed_text(),
                                       lost=self.session_lost, pct=pct, outage=outage_text,
                                       best="%.0f" % best, worst="%.0f" % worst,
                                       unit=t("unit_ms")))
            except Exception:
                pass
        self._check_alerts(v, now)

    def _check_alerts(self, v, now):
        # Hysteresis + cooldown so alerts do not spam the log.
        good = [p for p in self.chart_points if p > 0]
        base = (sum(good[-30:]) / len(good[-30:])) if len(good) >= 10 else None
        state = self.alert_state
        if v <= 0:
            if state != "down" and now - self.alert_last_time > 5:
                self.alert_state = "down"
                self.alert_last_time = now
                self.log(t("alert_lost"))
                self.set_status(t("alert_lost"))
                self._beep(600, 180)
            return
        if state == "down":
            self.alert_state = "ok"
            self.alert_last_time = now
            self.log(t("alert_back", v="%.0f" % v))
            self.set_status(t("alert_back", v="%.0f" % v))
            return
        if base is not None and base > 0:
            if state == "ok" and v > max(base * 2.5, base + 80) and now - self.alert_last_time > 30:
                self.alert_state = "spike"
                self.alert_last_time = now
                self.log(t("alert_spike", v="%.0f" % v, avg="%.0f" % base))
                self.set_status(t("alert_spike", v="%.0f" % v, avg="%.0f" % base))
                self._beep(880, 120)
                return
            if state == "spike" and v < base * 1.5:
                self.alert_state = "ok"
                self.alert_last_time = now
                self.log(t("alert_calmed", v="%.0f" % v))
                self.set_status(t("alert_calmed", v="%.0f" % v))
                return

    def _beep(self, freq=800, ms=120):
        try:
            import winsound
            winsound.Beep(int(freq), int(ms))
        except Exception:
            try:
                self.root.bell()
            except Exception:
                pass

    def update_chart_stats(self):
        if not hasattr(self, "chart_stats_var"):
            return
        pts = self.chart_points
        unit = self.chart_unit()
        if pts:
            cur = pts[-1]
            avg = sum(pts) / len(pts)
            mx = max(pts)
            text = "   ".join([t("chart_current", v=cur, unit=unit),
                               t("chart_avg", v=avg, unit=unit),
                               t("chart_max", v=mx, unit=unit)])
        else:
            text = ""
        try:
            self.chart_stats_var.set(text)
            mode_label = t("chart_ping") if self.chart_mode == "ping" else t("chart_download")
            self.chart_mode_label.configure(text=mode_label)
        except Exception:
            pass

    def draw_chart(self):
        if not hasattr(self, "chart_canvas"):
            return
        th = theme()
        c = self.chart_canvas
        try:
            w = c.winfo_width()
            h = c.winfo_height()
        except Exception:
            return
        if w < 60 or h < 40:
            return
        try:
            c.delete("all")
        except Exception:
            return
        left, right, top, bottom = 52, 14, 14, 26
        plot_w = max(w - left - right, 10)
        plot_h = max(h - top - bottom, 10)
        pts = self.chart_points[-900:]
        maxv = max(pts) if pts else 1.0
        if maxv <= 0:
            maxv = 1.0
        # Smooth scale: round up to a nice number
        nice = maxv * 1.15
        power = 10 ** int(len(str(int(nice))) - 1) if nice >= 1 else 1
        steps = [1, 1.5, 2, 2.5, 5, 10]
        scale_max = nice
        for s in steps:
            if s * power >= nice:
                scale_max = s * power
                break
        # Grid + y labels
        for i in range(5):
            frac = i / 4.0
            y = top + plot_h - frac * plot_h
            val = scale_max * frac
            c.create_line(left, y, left + plot_w, y, fill=th["chart_grid"], width=1)
            c.create_text(left - 6, y, anchor="e", text=f"{val:.0f}" if val >= 10 or val == 0 else f"{val:.1f}",
                          fill=th["chart_text"], font=("Segoe UI", 8))
        c.create_text(left + plot_w, top - 6, anchor="e", text=self.chart_unit(), fill=th["chart_text"], font=("Segoe UI", 8))
        if len(pts) < 2:
            c.create_text(left + plot_w / 2, top + plot_h / 2, anchor="center",
                          text=t("chart_no_data"), fill=th["muted"], font=("Segoe UI", 10))
            return
        coords = []
        n = len(pts)
        for i, v in enumerate(pts):
            x = left + (plot_w * i / max(n - 1, 1))
            y = top + plot_h - (v / scale_max) * plot_h
            coords.append(x)
            coords.append(y)
        # Filled area under the line
        fill_coords = [left, top + plot_h] + coords + [left + plot_w, top + plot_h]
        try:
            c.create_polygon(fill_coords, fill=th["chart_line"], stipple="gray25", outline="")
        except Exception:
            pass
        c.create_line(coords, fill=th["chart_line"], width=2)
        # Last point dot
        try:
            lx, ly = coords[-2], coords[-1]
            c.create_oval(lx - 3, ly - 3, lx + 3, ly + 3, fill=th["chart_line"], outline="")
        except Exception:
            pass

    # -- diagnostics ------------------------------------------------------
    def start_diagnostics(self):
        if self.busy.is_set():
            return
        self.busy.set()
        for item in self.tree.get_children():
            self.tree.delete(item)
        self.set_status(t("diag_running"))
        self.log(t("diag_started"))
        threading.Thread(target=self._diag_worker, daemon=True).start()

    def _diag_worker(self):
        try:
            checks, info = run_diagnostics(on_progress=self.log)
        except Exception as e:
            checks, info = [Check(t("check_adapters"), "fail", t("internal_error", err=e))], {}
        self.last_checks, self.last_info = checks, info

        def fill():
            try:
                for item in self.tree.get_children():
                    self.tree.delete(item)
                for c in checks:
                    iid = self.tree.insert("", "end", values=(status_text(c.status), f"{c.name} — {c.detail}"))
                    self.tree.item(iid, tags=(c.status,))
                self.log(t("diag_done"))
                bad = [c for c in checks if c.status in ("warn", "fail")]
                if not bad:
                    self.status_var.set(t("all_ok"))
                else:
                    self.status_var.set(t("issues_found", n=len(bad)))
            finally:
                self.busy.clear()
        self._post_ui(fill)

    # -- speed test -------------------------------------------------------
    def start_speed(self):
        if self.busy.is_set():
            return
        # Pause (do not stop) the continuous ping monitor during the speed test.
        self.ping_paused = True
        self.busy.set()
        self.chart_clear("download")
        self.set_status(t("speed_measuring"))
        self.log(t("log_speed_title"))

        def on_sample(inst, total):
            try:
                self._post_ui(lambda v=inst: self.chart_add_point(v))
            except Exception:
                pass

        def worker():
            r = download_speed(on_sample=on_sample)
            if r.get("ok"):
                msg = t("log_speed_result", mbps=r["mbps"], mb=r["bytes"] / 1e6, sec=r["sec"])
            else:
                msg = t("log_speed_fail", err=r.get("error", "network"))
            self.log(msg)
            self.set_status(msg)
            self.ping_paused = False
            self.busy.clear()

        threading.Thread(target=worker, daemon=True).start()

    # -- ping monitor -----------------------------------------------------
    def toggle_ping_monitor(self):
        if self.ping_running:
            self.stop_ping_monitor()
        else:
            self.start_ping_monitor()

    def start_ping_monitor(self):
        if self.ping_running:
            return
        self.ping_running = True
        self.ping_stop.clear()
        self.session_start = time.time()
        self.session_lost = 0
        self.session_total = 0
        self.session_outage_start = None
        self.session_longest_outage = 0.0
        self.alert_state = "ok"
        self.alert_last_time = 0.0
        self.chart_clear("ping")
        try:
            self.ping_btn.configure(text=t("ping_monitor_stop"))
        except Exception:
            pass
        self.log(t("ping_monitor_started"))

        def worker():
            while not self.ping_stop.is_set():
                if self.ping_paused:
                    self.ping_stop.wait(0.3)
                    continue
                p = ping_host("8.8.8.8", count=1, timeout_ms=1000)
                if not self.ping_stop.is_set() and not self.ping_paused:
                    val = p["avg_ms"] if (p["ok"] and p["avg_ms"] is not None) else 0.0
                    # Tkinter `after` only works from a thread while mainloop() runs.
                    # Fall back to a queue drained by a periodic poll in the UI thread,
                    # so monitoring also works when the event loop is pumped manually.
                    try:
                        self._ping_queue.put(val)
                    except Exception:
                        pass
                self.ping_stop.wait(0.4)

        threading.Thread(target=worker, daemon=True).start()

    def stop_ping_monitor(self):
        self.ping_stop.set()
        self.ping_running = False
        try:
            if hasattr(self, "ping_btn"):
                self.ping_btn.configure(text=t("ping_monitor_start"))
        except Exception:
            pass
        self.log(t("ping_monitor_stopped"))

    # -- fixes ------------------------------------------------------------
    def apply_fix(self, key):
        fn_map = {k: (label_key, confirm_key, fn) for k, label_key, _na, confirm_key, fn in FIXES}
        _label, confirm_key, fn = fn_map[key]
        if not messagebox.askyesno(t("confirm_title"), t(confirm_key), parent=self.root):
            return
        self.log(t("log_fix_start", fixkey=key))
        self.set_status(t("fix_running"))

        def worker():
            try:
                rc, out = fn()
            except Exception as e:
                rc, out = -1, str(e)
            self.log(out or t("log_no_output"))
            self.log(t("log_fix_done", code=rc))
            if key in ("winsock", "ipreset") and rc == 0:
                self.log(t("log_reboot"))
            self.set_status(t("fix_done_hint"))
            self.busy.clear()

        self.busy.set()
        threading.Thread(target=worker, daemon=True).start()

    def restart_active(self):
        adapter = self.last_info.get("active_adapter")
        if not adapter:
            adapters, _ = get_ipconfig()
            adapter = active_adapter(adapters)
        if not adapter:
            messagebox.showwarning(t("adapter_warn_title"), t("adapter_warn_text"), parent=self.root)
            return
        name = adapter["name"]
        if not messagebox.askyesno(t("confirm_title"), t("fix_restart_adapter_confirm", name=name), parent=self.root):
            return
        self.log(t("log_adapter_restart", name=name))

        def worker():
            rc, out = fix_restart_adapter(name)
            self.log(out or t("log_no_output"))
            self.log(t("log_fix_done", code=rc))
            self.busy.clear()

        self.busy.set()
        threading.Thread(target=worker, daemon=True).start()

    # -- network devices window ------------------------------------------
    def show_devices(self):
        try:
            if self.dev_win is not None and self.dev_win.winfo_exists():
                self.dev_win.lift()
                self.dev_win.focus_set()
                return
        except Exception:
            pass
        th = theme()
        win = tk.Toplevel(self.root)
        self.dev_win = win
        win.title(t("dev_title"))
        win.geometry("780x470")
        win.minsize(620, 340)
        try:
            win.configure(bg=th["bg"])
        except Exception:
            pass
        head = ttk.Frame(win, padding=(10, 8, 10, 4))
        head.pack(fill="x")
        scan_btn = RoundedButton(head, text=t("dev_scan"), accent=True, bold=True, width=210,
                                 command=lambda: self._start_dev_scan(tree, status_var, scan_btn))
        scan_btn.pack(side="left")
        status_var = tk.StringVar(value="—")
        ttk.Label(head, textvariable=status_var).pack(side="left", padx=12)
        body = ttk.Frame(win, padding=(10, 4, 10, 10))
        body.pack(fill="both", expand=True)
        cols = ("role", "ip", "mac", "vendor", "host", "resp")
        tree = ttk.Treeview(body, columns=cols, show="headings")
        headings = {
            "role": t("dev_role"), "ip": t("dev_ip"), "mac": t("dev_mac"),
            "vendor": t("dev_vendor"), "host": t("dev_host"), "resp": t("dev_resp"),
        }
        for c in cols:
            tree.heading(c, text=headings[c])
        tree.column("role", width=130, stretch=False)
        tree.column("ip", width=120, stretch=False)
        tree.column("mac", width=150, stretch=False)
        tree.column("vendor", width=130, stretch=False)
        tree.column("host", width=170)
        tree.column("resp", width=90, stretch=False)
        sb = ttk.Scrollbar(body, orient="vertical", command=tree.yview)
        tree.configure(yscrollcommand=sb.set)
        tree.pack(side="left", fill="both", expand=True)
        sb.pack(side="right", fill="y")

        def _close():
            self.dev_win = None
            try:
                win.destroy()
            except Exception:
                pass

        win.protocol("WM_DELETE_WINDOW", _close)
        win.lift()
        try:
            win.focus_set()
        except Exception:
            pass
        # Auto-start a scan when the window opens.
        self.root.after(150, lambda: self._start_dev_scan(tree, status_var, scan_btn))

    def _start_dev_scan(self, tree, status_var, button):
        status_var.set(t("dev_scanning"))
        try:
            button.state(["disabled"])
        except Exception:
            pass
        for item in tree.get_children():
            tree.delete(item)

        def worker():
            try:
                net, devices = scan_network()
            except ValueError as e:
                if str(e) == "no_subnet":
                    self._post_ui(lambda: status_var.set(t("dev_no_subnet")))
                else:
                    self._post_ui(lambda ee=str(e): status_var.set(t("dev_failed", err=ee)))
                self._post_ui(self._dev_scan_end, button)
                return
            except Exception as e:
                self._post_ui(lambda ee=str(e): status_var.set(t("dev_failed", err=ee)))
                self._post_ui(self._dev_scan_end, button)
                return

            def fill():
                for idx, d in enumerate(devices):
                    role_key = {"router": "role_router", "self": "role_self", "device": "role_device"}.get(d["role"], "role_device")
                    vals = (t(role_key), d["ip"], d["mac"], d["vendor"], d["host"],
                            ("%.0f" % d["ms"]) if d["ms"] is not None else "—")
                    tag = "router" if d["role"] == "router" else ("self" if d["role"] == "self" else "")
                    tree.insert("", "end", iid=str(idx), values=vals, tags=(tag,) if tag else ())
                status_var.set(t("dev_done", n=len(devices), net=net))
                self._dev_scan_end(button)

            self._post_ui(fill)

        threading.Thread(target=worker, daemon=True).start()
        self.log(t("dev_scanning"))

    def _dev_scan_end(self, button):
        try:
            button.state(["!disabled"])
        except Exception:
            pass

    # -- processes window -------------------------------------------------
    def show_processes(self):
        try:
            if self.proc_win is not None and self.proc_win.winfo_exists():
                self.proc_win.lift()
                self.proc_win.focus_set()
                return
        except Exception:
            pass
        th = theme()
        win = tk.Toplevel(self.root)
        self.proc_win = win
        win.title(t("proc_title"))
        win.geometry("940x560")
        win.minsize(760, 420)
        try:
            win.configure(bg=th["bg"])
        except Exception:
            pass
        head = ttk.Frame(win, padding=(10, 8, 10, 4))
        head.pack(fill="x")
        refresh_btn = RoundedButton(head, text=t("proc_refresh"), accent=True, bold=True, width=160,
                                    command=lambda: self._refresh_processes(tree, status_var, refresh_btn))
        refresh_btn.pack(side="left")
        sort_ram_btn = RoundedButton(head, text=t("proc_sort_ram"), width=200,
                                     command=lambda: self._set_proc_sort("ram", tree, status_var, refresh_btn))
        sort_ram_btn.pack(side="left", padx=6)
        sort_cpu_btn = RoundedButton(head, text=t("proc_sort_cpu"), width=200,
                                     command=lambda: self._set_proc_sort("cpu", tree, status_var, refresh_btn))
        sort_cpu_btn.pack(side="left")
        self.proc_auto_var = tk.BooleanVar(value=False)
        auto_box = ttk.Checkbutton(head, text=t("proc_auto"), variable=self.proc_auto_var,
                                   command=self._toggle_proc_auto)
        auto_box.pack(side="left", padx=12)
        status_var = tk.StringVar(value="—")
        ttk.Label(head, textvariable=status_var).pack(side="right")

        body = ttk.Frame(win, padding=(10, 4, 10, 6))
        body.pack(fill="both", expand=True)
        cols = ("name", "pid", "imp", "cpu", "ram", "disk", "conns")
        tree = ttk.Treeview(body, columns=cols, show="headings")
        tree.heading("name", text=t("proc_name"))
        tree.heading("pid", text=t("proc_pid"))
        tree.heading("imp", text=t("proc_importance"))
        tree.heading("cpu", text=t("proc_cpu"))
        tree.heading("ram", text=t("proc_ram"))
        tree.heading("disk", text=t("proc_disk"))
        tree.heading("conns", text=t("proc_conns"))
        tree.column("name", width=210)
        tree.column("pid", width=70, stretch=False)
        tree.column("imp", width=190, stretch=False)
        tree.column("cpu", width=80, stretch=False)
        tree.column("ram", width=100, stretch=False)
        tree.column("disk", width=170, stretch=False)
        tree.column("conns", width=100, stretch=False)
        sb = ttk.Scrollbar(body, orient="vertical", command=tree.yview)
        tree.configure(yscrollcommand=sb.set)
        tree.pack(side="left", fill="both", expand=True)
        sb.pack(side="right", fill="y")
        th = theme()
        tree.tag_configure("critical", foreground=th["fail"])
        tree.tag_configure("system", foreground=th["warn"])
        tree.tag_configure("program", foreground=th["ok"])
        tree.tag_configure("unknown", foreground=th["muted"])

        detail_var = tk.StringVar(value=t("proc_selected_none"))
        detail = ttk.Label(win, textvariable=detail_var, wraplength=900, justify="left")
        detail.pack(fill="x", padx=10, pady=(0, 10))

        def on_select(_event=None):
            sel = tree.selection()
            if not sel:
                detail_var.set(t("proc_selected_none"))
                return
            iid = sel[0]
            try:
                idx = int(iid)
            except Exception:
                return
            if idx < 0 or idx >= len(self.proc_cache):
                return
            pr = self.proc_cache[idx]
            imp_key = "imp_" + pr.get("importance", "unknown")
            path = pr.get("path") or "—"
            detail_var.set(
                f"{pr.get('name','')}  PID {pr.get('pid','')}  •  {t(imp_key)}"
                f"  •  CPU {pr.get('cpu',0):.1f}%  •  RAM {pr.get('ram_mb',0):.0f} MB"
                f"  •  {t('proc_disk')}: {pr.get('read_mb',0):.1f} / {pr.get('write_mb',0):.1f} MB"
                f"  •  {t('proc_conns')}: {pr.get('conns',0)}"
                f"  •  {t('proc_path')}: {path}"
            )

        tree.bind("<<TreeviewSelect>>", on_select)

        def _close():
            self.proc_auto_var.set(False)
            self._cancel_proc_auto()
            self.proc_win = None
            try:
                win.destroy()
            except Exception:
                pass

        win.protocol("WM_DELETE_WINDOW", _close)
        win.lift()
        try:
            win.focus_set()
        except Exception:
            pass
        self.root.after(150, lambda: self._refresh_processes(tree, status_var, refresh_btn))

    def _set_proc_sort(self, mode, tree, status_var, button):
        self.proc_sort = mode
        self._refresh_processes(tree, status_var, button)

    def _toggle_proc_auto(self):
        if getattr(self, "proc_auto_var", None) is not None and self.proc_auto_var.get():
            self._schedule_proc_auto()
        else:
            self._cancel_proc_auto()

    def _cancel_proc_auto(self):
        if self.proc_auto_after:
            try:
                self.root.after_cancel(self.proc_auto_after)
            except Exception:
                pass
            self.proc_auto_after = None

    def _schedule_proc_auto(self):
        self._cancel_proc_auto()
        self.proc_auto_after = self.root.after(5000, self._proc_auto_tick)

    def _proc_auto_tick(self):
        self.proc_auto_after = None
        try:
            if self.proc_win is None or not self.proc_win.winfo_exists():
                return
        except Exception:
            return
        if not (hasattr(self, "proc_auto_var") and self.proc_auto_var.get()):
            return
        # Refresh using stored widgets if available.
        if hasattr(self, "_proc_tree"):
            self._refresh_processes(self._proc_tree, self._proc_status, self._proc_refresh_btn)
        self._schedule_proc_auto()

    def _refresh_processes(self, tree, status_var, button):
        self._proc_tree = tree
        self._proc_status = status_var
        self._proc_refresh_btn = button
        status_var.set(t("proc_loading"))
        try:
            button.state(["disabled"])
        except Exception:
            pass

        def worker():
            try:
                procs = get_processes()
            except Exception as e:
                def fail():
                    status_var.set(t("proc_failed", err=str(e)))
                    try:
                        button.state(["!disabled"])
                    except Exception:
                        pass
                self._post_ui(fail)
                return
            if self.proc_sort == "cpu":
                procs = sorted(procs, key=lambda x: x.get("cpu", 0), reverse=True)
            else:
                procs = sorted(procs, key=lambda x: x.get("ram_mb", 0), reverse=True)
            self.proc_cache = procs

            def fill():
                for item in tree.get_children():
                    tree.delete(item)
                imp_names = {
                    "critical": t("imp_critical"),
                    "system": t("imp_system"),
                    "program": t("imp_program"),
                    "unknown": t("imp_unknown"),
                }
                for idx, pr in enumerate(procs):
                    imp = pr.get("importance", "unknown")
                    vals = (pr.get("name", ""), pr.get("pid", ""),
                            imp_names.get(imp, imp),
                            "%.1f" % pr.get("cpu", 0.0),
                            "%.0f" % pr.get("ram_mb", 0.0),
                            "%.1f / %.1f" % (pr.get("read_mb", 0.0), pr.get("write_mb", 0.0)),
                            pr.get("conns", 0))
                    tree.insert("", "end", iid=str(idx), values=vals, tags=(imp,))
                status_var.set(t("proc_done", n=len(procs)))
                try:
                    button.state(["!disabled"])
                except Exception:
                    pass

            self._post_ui(fill)

        threading.Thread(target=worker, daemon=True).start()

    # -- internet processes window ----------------------------------------
    def show_internet_processes(self):
        try:
            if self.inet_win is not None and self.inet_win.winfo_exists():
                self.inet_win.lift()
                self.inet_win.focus_set()
                return
        except Exception:
            pass
        th = theme()
        win = tk.Toplevel(self.root)
        self.inet_win = win
        win.title(t("inet_title"))
        win.geometry("980x560")
        win.minsize(800, 420)
        try:
            win.configure(bg=th["bg"])
        except Exception:
            pass
        head = ttk.Frame(win, padding=(10, 8, 10, 4))
        head.pack(fill="x")
        refresh_btn = RoundedButton(head, text=t("inet_refresh"), accent=True, bold=True, width=160,
                                    command=lambda: self._refresh_internet(tree, status_var, refresh_btn))
        refresh_btn.pack(side="left")
        self.inet_auto_var = tk.BooleanVar(value=False)
        auto_box = ttk.Checkbutton(head, text=t("inet_auto"), variable=self.inet_auto_var,
                                   command=self._toggle_inet_auto)
        auto_box.pack(side="left", padx=12)
        status_var = tk.StringVar(value="—")
        ttk.Label(head, textvariable=status_var).pack(side="right")

        body = ttk.Frame(win, padding=(10, 4, 10, 6))
        body.pack(fill="both", expand=True)
        cols = ("name", "pid", "verdict", "conns", "ext", "listen", "rx", "tx", "ram", "cpu")
        tree = ttk.Treeview(body, columns=cols, show="headings")
        tree.heading("name", text=t("inet_name"))
        tree.heading("pid", text=t("inet_pid"))
        tree.heading("verdict", text=t("inet_verdict"))
        tree.heading("conns", text=t("inet_conns"))
        tree.heading("ext", text=t("inet_external"))
        tree.heading("listen", text=t("inet_listen"))
        tree.heading("rx", text=t("inet_rx"))
        tree.heading("tx", text=t("inet_tx"))
        tree.heading("ram", text=t("inet_ram"))
        tree.heading("cpu", text=t("inet_cpu"))
        tree.column("name", width=200)
        tree.column("pid", width=70, stretch=False)
        tree.column("verdict", width=170, stretch=False)
        tree.column("conns", width=100, stretch=False)
        tree.column("ext", width=90, stretch=False)
        tree.column("listen", width=110, stretch=False)
        tree.column("rx", width=120, stretch=False)
        tree.column("tx", width=120, stretch=False)
        tree.column("ram", width=90, stretch=False)
        tree.column("cpu", width=80, stretch=False)
        sb = ttk.Scrollbar(body, orient="vertical", command=tree.yview)
        tree.configure(yscrollcommand=sb.set)
        tree.pack(side="left", fill="both", expand=True)
        sb.pack(side="right", fill="y")
        th = theme()
        # Red = danger, Yellow = watch, Green = OK. Bright colours, clear at a glance.
        is_dark = SETTINGS.get("theme") in ("dark", "ocean", "forest", "sunset")
        c_danger = "#ff7b7b" if is_dark else "#b03030"
        c_watch = "#ffd166" if is_dark else "#8a5a00"
        c_ok = "#7ee787" if is_dark else "#1e7a34"
        tree.tag_configure("danger", foreground=c_danger)
        tree.tag_configure("watch", foreground=c_watch)
        tree.tag_configure("ok", foreground=c_ok)

        detail_var = tk.StringVar(value=t("inet_detail_none"))
        verdict_var = tk.StringVar(value="")
        detail = ttk.Label(win, textvariable=detail_var, wraplength=940, justify="left")
        detail.pack(fill="x", padx=10, pady=(0, 2))
        vlabel = ttk.Label(win, textvariable=verdict_var, wraplength=940, justify="left")
        vlabel.pack(fill="x", padx=10, pady=(0, 10))

        def on_select(_event=None):
            sel = tree.selection()
            if not sel:
                detail_var.set(t("inet_detail_none"))
                verdict_var.set("")
                return
            try:
                idx = int(sel[0])
            except Exception:
                return
            if idx < 0 or idx >= len(self.inet_cache):
                return
            pr = self.inet_cache[idx]
            verdict = pr.get("verdict", "ok")
            remotes = ", ".join(pr.get("remotes") or []) or "—"
            remain = t("inet_detail", total=pr.get("conns", 0), ext=pr.get("external", 0),
                       listen=pr.get("listening", 0), rx="%.0f" % pr.get("rx_kbps", 0.0),
                       tx="%.0f" % pr.get("tx_kbps", 0.0), ram="%.0f" % pr.get("ram_mb", 0.0),
                       cpu="%.1f" % pr.get("cpu", 0.0), path=(pr.get("path") or "—"))
            imp_key = "imp_" + pr.get("importance", "unknown")
            detail_var.set(f"{pr.get('name','')}  PID {pr.get('pid','')}  •  {t(imp_key)}  •  {remain}  •  {remotes}")
            note_key = "verdict_note_" + verdict
            vlabel.configure(foreground={"danger": c_danger, "watch": c_watch, "ok": c_ok}.get(verdict, th["fg"]))
            verdict_var.set(t("verdict_" + verdict) + ": " + t(note_key))

        tree.bind("<<TreeviewSelect>>", on_select)

        def _close():
            try:
                self.inet_auto_var.set(False)
            except Exception:
                pass
            self._cancel_inet_auto()
            self.inet_win = None
            try:
                win.destroy()
            except Exception:
                pass

        win.protocol("WM_DELETE_WINDOW", _close)
        win.lift()
        try:
            win.focus_set()
        except Exception:
            pass
        self._inet_tree = tree
        self._inet_status = status_var
        self._inet_refresh_btn = refresh_btn
        self.root.after(150, lambda: self._refresh_internet(tree, status_var, refresh_btn))

    def _toggle_inet_auto(self):
        if getattr(self, "inet_auto_var", None) is not None and self.inet_auto_var.get():
            self._schedule_inet_auto()
        else:
            self._cancel_inet_auto()

    def _cancel_inet_auto(self):
        if getattr(self, "inet_auto_after", None):
            try:
                self.root.after_cancel(self.inet_auto_after)
            except Exception:
                pass
            self.inet_auto_after = None

    def _schedule_inet_auto(self):
        self._cancel_inet_auto()
        self.inet_auto_after = self.root.after(7000, self._inet_auto_tick)

    def _inet_auto_tick(self):
        self.inet_auto_after = None
        try:
            if self.inet_win is None or not self.inet_win.winfo_exists():
                return
        except Exception:
            return
        if not (hasattr(self, "inet_auto_var") and self.inet_auto_var.get()):
            return
        if hasattr(self, "_inet_tree"):
            self._refresh_internet(self._inet_tree, self._inet_status, self._inet_refresh_btn)
        self._schedule_inet_auto()

    def _refresh_internet(self, tree, status_var, button):
        self._inet_tree = tree
        self._inet_status = status_var
        self._inet_refresh_btn = button
        status_var.set(t("inet_loading"))
        try:
            button.state(["disabled"])
        except Exception:
            pass

        def worker():
            try:
                rows = get_internet_processes(2.0)
            except Exception as e:
                def fail(ee=str(e)):
                    status_var.set(t("inet_failed", err=ee))
                    try:
                        button.state(["!disabled"])
                    except Exception:
                        pass
                self._post_ui(fail, )
                try:
                    button.state(["!disabled"])
                except Exception:
                    pass
                return
            self.inet_cache = rows

            def fill():
                for item in tree.get_children():
                    tree.delete(item)
                verdict_names = {"ok": t("verdict_ok"), "watch": t("verdict_watch"), "danger": t("verdict_danger")}
                for idx, pr in enumerate(rows):
                    verdict = pr.get("verdict", "ok")
                    # Row colour comes from the verdict tag: red danger, yellow watch, green ok.
                    vals = (pr.get("name", ""), pr.get("pid", ""),
                            verdict_names.get(verdict, verdict),
                            pr.get("conns", 0), pr.get("external", 0), pr.get("listening", 0),
                            "%.0f" % pr.get("rx_kbps", 0.0), "%.0f" % pr.get("tx_kbps", 0.0),
                            "%.0f" % pr.get("ram_mb", 0.0), "%.1f" % pr.get("cpu", 0.0))
                    tree.insert("", "end", iid=str(idx), values=vals, tags=(verdict,))
                if rows:
                    status_var.set(t("inet_done", n=len(rows)))
                else:
                    status_var.set(t("inet_none"))
                try:
                    button.state(["!disabled"])
                except Exception:
                    pass

            self._post_ui(fill)

        threading.Thread(target=worker, daemon=True).start()

    # -- network tools window (functions from NETworkManager, our style) --
    def show_tools(self):
        try:
            if self.tools_win is not None and self.tools_win.winfo_exists():
                self.tools_win.lift(); self.tools_win.focus_set(); return
        except Exception:
            pass
        th = theme()
        win = tk.Toplevel(self.root)
        self.tools_win = win
        win.title(t("tools_title"))
        win.geometry("860x620")
        win.minsize(700, 470)
        try: win.configure(bg=th["bg"])
        except Exception: pass

        # Left: tool list (our Treeview/rounded style, no new visuals)
        left = ttk.Frame(win, padding=(10, 10, 6, 10))
        left.pack(side="left", fill="y")
        tool_ids = ["dns","trace","ports","subnet","bits","sntp","geo","whois","wol","mdns",
                    "adapters","wifi","conn","listen","neigh","firewall","hosts"]
        list_tree = ttk.Treeview(left, columns=("name",), show="headings", selectmode="browse")
        list_tree.heading("name", text=t("tools_title"))
        list_tree.column("name", width=190)
        for tid in tool_ids:
            list_tree.insert("", "end", iid=tid, values=(t("tool_"+tid),))
        list_tree.pack(fill="both", expand=True)
        sb0 = ttk.Scrollbar(left, orient="vertical", command=list_tree.yview)
        list_tree.configure(yscrollcommand=sb0.set); sb0.pack(side="right", fill="y")

        right = ttk.Frame(win, padding=(6, 10, 10, 10))
        right.pack(side="left", fill="both", expand=True)

        # Inputs row (host/server/type etc. built per tool)
        in_frame = ttk.LabelFrame(right, text=t("tool_host"))
        in_frame.pack(fill="x", pady=(0, 6))
        host_var = tk.StringVar(value="example.com")
        host_entry = ttk.Entry(in_frame, textvariable=host_var, width=34)
        host_entry.pack(side="left", padx=(8, 4), pady=6)
        ttk.Label(in_frame, text=t("tool_server")).pack(side="left", padx=(10, 2))
        server_var = tk.StringVar(value="")
        ttk.Entry(in_frame, textvariable=server_var, width=16).pack(side="left", padx=2, pady=6)
        ttk.Label(in_frame, text=t("tool_type")).pack(side="left", padx=(10, 2))
        type_var = tk.StringVar(value="A")
        ttk.Combobox(in_frame, textvariable=type_var, values=["A","AAAA","CNAME","MX","NS","PTR","SRV","TXT","SOA"],
                     state="readonly", width=8).pack(side="left", padx=2, pady=6)
        # second row: ports/profile/hops/mac/value variants share same entries (label changes via hint)
        extra_frame = ttk.Frame(right)
        extra_frame.pack(fill="x", pady=(0, 6))
        ttk.Label(extra_frame, text=t("tool_ports_label")).pack(side="left")
        ports_var = tk.StringVar(value="80,443")
        ttk.Entry(extra_frame, textvariable=ports_var, width=22).pack(side="left", padx=4)
        ttk.Label(extra_frame, text=t("tool_profile")).pack(side="left", padx=(10, 2))
        prof_names = [t("prof_common"), t("prof_web"), t("prof_mail"), t("prof_file"), t("prof_remote"), t("prof_dns"), "—"]
        prof_map = {prof_names[0]:"common", prof_names[1]:"web", prof_names[2]:"mail",
                    prof_names[3]:"file", prof_names[4]:"remote", prof_names[5]:"dns", "—":""}
        prof_var = tk.StringVar(value=prof_names[0])
        ttk.Combobox(extra_frame, textvariable=prof_var, values=prof_names, state="readonly", width=16).pack(side="left", padx=2)
        ttk.Label(extra_frame, text=t("tool_hops")).pack(side="left", padx=(10, 2))
        hops_var = tk.StringVar(value="20")
        ttk.Entry(extra_frame, textvariable=hops_var, width=6).pack(side="left", padx=2)

        hint_var = tk.StringVar(value="")
        ttk.Label(right, textvariable=hint_var).pack(fill="x", pady=(0, 6))

        head = ttk.Frame(right)
        head.pack(fill="x", pady=(0, 6))
        run_btn = RoundedButton(head, text=t("tool_run"), accent=True, bold=True, width=150, command=lambda: self._run_tool())
        run_btn.pack(side="left")
        status_var = tk.StringVar(value="—")
        ttk.Label(head, textvariable=status_var).pack(side="left", padx=12)
        RoundedButton(head, text=t("tool_export"), width=210, command=lambda: self._export_tool_result()).pack(side="right")

        # Result: text + tree (tree hidden by default, shown for table tools)
        res_frame = ttk.LabelFrame(right, text=t("tool_result"))
        res_frame.pack(fill="both", expand=True)
        res_text = scrolledtext.ScrolledText(res_frame, wrap="word", font=("Consolas", 10),
                    bg=th["log_bg"], fg=th["fg"], insertbackground=th["fg"],
                    highlightthickness=1, highlightbackground=th["border"])
        res_text.pack(fill="both", expand=True, padx=6, pady=6)
        res_text.insert("1.0", t("tool_no_result")); res_text.configure(state="disabled")
        tree_frame = ttk.Frame(res_frame)
        res_tree = ttk.Treeview(tree_frame, show="headings")
        sb = ttk.Scrollbar(tree_frame, orient="vertical", command=res_tree.yview)
        res_tree.configure(yscrollcommand=sb.set)
        res_tree.pack(side="left", fill="both", expand=True)
        sb.pack(side="right", fill="y")

        def set_text(txt):
            try:
                tree_frame.pack_forget(); res_text.pack(fill="both", expand=True, padx=6, pady=6)
                res_text.configure(state="normal"); res_text.delete("1.0", "end")
                res_text.insert("1.0", txt or ""); res_text.configure(state="disabled")
            except Exception: pass
            self.tools_cache["text"] = txt or ""

        def set_tree(cols, headings, rows):
            try:
                for c in res_tree["columns"]: res_tree.column(c, width=10)
                for item in res_tree.get_children(): res_tree.delete(item)
                res_tree.configure(columns=cols)
                for c in cols:
                    res_tree.heading(c, text=headings.get(c, c))
                    res_tree.column(c, width=140)
                for i, r in enumerate(rows):
                    res_tree.insert("", "end", iid=str(i), values=tuple(str(r.get(c, "")) for c in cols))
                res_text.pack_forget(); tree_frame.pack(fill="both", expand=True, padx=6, pady=6)
            except Exception:
                pass
            self.tools_cache["rows"] = rows; self.tools_cache["cols"] = cols
            lines = ["\t".join(headings.get(c, c) for c in cols)]
            for r in rows: lines.append("\t".join(str(r.get(c, "")) for c in cols))
            self.tools_cache["text"] = "\n".join(lines)

        self._tools_set_text = set_text; self._tools_set_tree = set_tree
        self._tools_vars = dict(host=host_var, server=server_var, type=type_var,
                                ports=ports_var, prof=lambda: prof_map.get(prof_var.get(), ""),
                                hops=hops_var, status=status_var, run_btn=run_btn)
        self._tools_current = [None]

        HINTS = {"dns":"tool_hint_dns","trace":"tool_hint_trace","ports":"tool_hint_ports",
                 "subnet":"tool_hint_subnet","bits":"tool_hint_bits","sntp":"tool_hint_sntp",
                 "geo":"tool_hint_geo","whois":"tool_hint_whois","wol":"tool_hint_wol"}
        def select_tool(event=None):
            sel = list_tree.selection()
            if not sel: return
            tid = sel[0]; self._tools_current[0] = tid
            hint_var.set(t(HINTS.get(tid, "")) if tid in HINTS else "")
            # sensible defaults
            defaults = {"dns":("example.com", head), "trace":("8.8.8.8",), "ports":("127.0.0.1",),
                        "subnet":("192.168.1.0/24",), "bits":("10 Mbit",), "sntp":("pool.ntp.org",),
                        "geo":("",), "whois":("example.com",), "wol":("",)}
            if tid in defaults:
                try: host_var.set(defaults[tid][0])
                except Exception: pass
            if tid in ("adapters","wifi","conn","listen","neigh","firewall","hosts","mdns"):
                self.root.after(120, lambda: self._run_tool())
        list_tree.bind("<<TreeviewSelect>>", select_tool)
        try:
            list_tree.selection_set("dns"); list_tree.focus("dns")
        except Exception: pass
        HINTS and hint_var.set(t("tool_hint_dns"))

        def _close():
            self.tools_win = None
            try: win.destroy()
            except Exception: pass
        win.protocol("WM_DELETE_WINDOW", _close)
        win.lift()
        try: win.focus_set()
        except Exception: pass

    def _export_tool_result(self):
        txt = self.tools_cache.get("text", "")
        if not txt:
            try: txt = (self.tools_cache.get("text") or "")
            except Exception: txt = ""
        if not txt:
            return
        import datetime
        ts = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
        path = os.path.join(os.path.expanduser("~"), "Desktop", f"net-tools-{ts}.txt")
        try:
            with open(path, "w", encoding="utf-8") as f: f.write(txt)
            messagebox.showinfo(t("tools_title"), t("tool_saved", path=path), parent=self.root)
        except Exception as e:
            messagebox.showerror(t("tools_title"), t("tool_save_fail", err=e), parent=self.root)

    def _run_tool(self):
        if tools_nm is None:
            try: self._tools_set_text("tools_nm module missing")
            except Exception: pass
            return
        tid = getattr(self, "_tools_current", [None])[0] or "dns"
        v = self._tools_vars
        host = v["host"].get().strip(); server = v["server"].get().strip()
        rtype = v["type"].get().strip() or "A"
        ports_txt = v["ports"].get().strip(); profile = v["prof"]()
        try: hops = max(1, min(64, int(v["hops"].get() or 20)))
        except Exception: hops = 20
        try:
            v["run_btn"].state(["disabled"]); v["status"].set(t("tool_running"))
        except Exception: pass
        set_text = self._tools_set_text; set_tree = self._tools_set_tree

        def fmt_geo(d):
            if d.get("error"): return f"{t('tool_geo')}: {d.get('error')}"
            return t("tool_geo_fmt", ip=d.get("ip",""), city=d.get("city",""), region=d.get("region",""),
                     country=d.get("country",""), zip=d.get("zip",""), lat=d.get("lat",""), lon=d.get("lon",""),
                     isp=d.get("isp",""), asn=d.get("asn",""))

        def worker():
            try:
                if tid == "dns":
                    out = tools_nm.dns_lookup(host or "example.com", server, rtype)
                    self._post_ui(set_text, out)
                elif tid == "trace":
                    r = tools_nm.traceroute((host or "8.8.8.8"), max_hops=hops)
                    rows = [{"n":h["n"], "host":h["host"], "times":h["times"]} for h in r["hops"]]
                    if rows:
                        self._post_ui(lambda: set_tree(("n","host","times"),
                            {"n":"#","host":t("col_remote"),"times":t("col_ms")}, rows))
                    else:
                        self._post_ui(set_text, r["raw"])
                elif tid == "ports":
                    ports = tools_nm.parse_ports(ports_txt, profile)
                    if not ports:
                        self._post_ui(set_text, t("tool_no_result")); return
                    rows = tools_nm.port_scan(host, ports)
                    self._post_ui(lambda: set_tree(("host","port","service","state","ms"),
                        {"host":t("col_host"),"port":t("col_port"),"service":t("col_service"),
                         "state":t("col_state"),"ms":t("col_ms")}, rows))
                    self._post_ui(lambda n=len(rows): v["status"].set(t("tool_ports_done", n=n)))
                elif tid == "subnet":
                    d = tools_nm.subnet_calc(host or "192.168.1.0/24")
                    txt = t("tool_subnet_fmt", network=d["network"], broadcast=d["broadcast"],
                            netmask=d["netmask"], prefix=d["prefix"], first=d["first"], last=d["last"],
                            hosts=d["hosts"], num=d["num_addresses"], wildcard=d["wildcard"])
                    self._post_ui(set_text, txt)
                elif tid == "bits":
                    d = tools_nm.bits_calc(host)
                    if d is None:
                        self._post_ui(set_text, t("tool_hint_bits"))
                    else:
                        txt = t("tool_bits_fmt", inp=d["input"], bits=("%.0f" % d["bits"]), bytes=("%.0f" % d["bytes"]),
                                kb=("%.4g" % d["kb"]), mb=("%.4g" % d["mb"]), gb=("%.4g" % d["gb"]),
                                kbit=("%.4g" % d["kbit"]), mbit=("%.4g" % d["mbit"]), gbit=("%.4g" % d["gbit"]))
                        self._post_ui(set_text, txt)
                elif tid == "sntp":
                    d = tools_nm.sntp_lookup(server or host or "pool.ntp.org")
                    if d.get("error"):
                        self._post_ui(set_text, d["error"])
                    else:
                        txt = t("tool_sntp_fmt", server=d["server"], stratum=d["stratum"], poll=d["poll"],
                                mode=d["mode"], rtt=d["rtt_ms"], offset=d["offset_sec"],
                                st=d["server_transmit"], lt=d["local_time"])
                        self._post_ui(set_text, txt)
                elif tid == "geo":
                    d = tools_nm.ip_geolocation(host)
                    self._post_ui(set_text, fmt_geo(d))
                elif tid == "whois":
                    out = tools_nm.whois_lookup(host)
                    self._post_ui(set_text, out)
                elif tid == "wol":
                    ok, msg = tools_nm.wake_on_lan(host)
                    self._post_ui(set_text, ("OK: " if ok else "ERR: ") + msg)
                elif tid == "mdns":
                    rows = tools_nm.mdns_discover(4)
                    txt = "\n".join(f"{r.get('from','')}  {r.get('raw','')}" for r in rows)
                    self._post_ui(set_text, txt)
                elif tid == "adapters":
                    rows0 = tools_nm.get_adapters_info()
                    rows = [{"name":r.get("Name",""),"status":r.get("Status",""),"link":r.get("Link",""),
                             "ipv4":r.get("IPv4",""),"gw":r.get("GW",""),"dns":r.get("DNS",""),"mac":r.get("MAC","")} for r in rows0]
                    self._post_ui(lambda: set_tree(("name","status","link","ipv4","gw","dns","mac"),
                        {"name":t("col_name"),"status":t("col_status"),"link":t("col_link"),
                         "ipv4":t("col_ipv4"),"gw":t("col_gw"),"dns":t("col_dns"),"mac":t("col_mac")}, rows))
                elif tid == "wifi":
                    r = tools_nm.wifi_networks()
                    if r["networks"]:
                        rows = [{"ssid":n["ssid"],"bssid":n["bssid"],"signal":n["signal"],
                                 "channel":n["channel"],"auth":n["auth"],"enc":n["enc"]} for n in r["networks"]]
                        self._post_ui(lambda: set_tree(("ssid","bssid","signal","channel","auth","enc"),
                            {"ssid":t("col_ssid"),"bssid":t("col_bssid"),"signal":t("col_signal"),
                             "channel":t("col_channel"),"auth":t("col_auth"),"enc":t("col_auth")}, rows))
                    else:
                        self._post_ui(set_text, t("tool_wifi_none") + "\n\n" + r["raw"][:800])
                elif tid in ("conn","listen"):
                    allrows = tools_nm.parse_net_connections()
                    if tid == "listen": allrows = [x for x in allrows if x["state"].upper()=="LISTENING" or (x["proto"]=="UDP" and x["remote_ip"] in ("0.0.0.0","::","*"))]
                    rows = [{"proto":x["proto"],"local":f"{x['local_ip']}:{x['local_port']}",
                             "remote":f"{x['remote_ip']}:{x['remote_port']}","state":x["state"],"pid":x["pid"]} for x in allrows[:1500]]
                    self._post_ui(lambda: set_tree(("proto","local","remote","state","pid"),
                        {"proto":t("col_proto"),"local":t("col_local"),"remote":t("col_remote"),
                         "state":t("col_state"),"pid":t("col_pid")}, rows))
                elif tid == "neigh":
                    self._post_ui(set_text, tools_nm.parse_neighbor())
                elif tid == "firewall":
                    self._post_ui(set_text, tools_nm.get_firewall_status())
                elif tid == "hosts":
                    self._post_ui(set_text, tools_nm.get_hosts_info())
                else:
                    self._post_ui(set_text, t("tool_no_result"))
            except Exception as e:
                self._post_ui(set_text, f"{t('internal_error', err=e)}")
            finally:
                def end():
                    try:
                        v["run_btn"].state(["!disabled"])
                        if v["status"].get() == t("tool_running"): v["status"].set("—")
                    except Exception: pass
                self._post_ui(end)
        threading.Thread(target=worker, daemon=True).start()
        try: self.log(f"{t('tools_title')}: {tid}")
        except Exception: pass


    def show_help(self):
        # Reuse the window if it is already open.
        try:
            if self.help_win is not None and self.help_win.winfo_exists():
                self.help_win.lift()
                self.help_win.focus_set()
                return
        except Exception:
            pass
        lang = SETTINGS.get("lang", "en")
        title = HELP_TITLES.get(lang, HELP_TITLES["en"])
        text = HELP_TEXT_RU if lang == "ru" else HELP_TEXT_EN
        th = theme()
        win = tk.Toplevel(self.root)
        self.help_win = win
        win.title(title)
        win.geometry("680x600")
        win.minsize(480, 380)
        try:
            win.configure(bg=th["bg"])
        except Exception:
            pass
        body = scrolledtext.ScrolledText(win, wrap="word", font=("Segoe UI", 11),
                                         bg=th["log_bg"], fg=th["fg"], insertbackground=th["fg"],
                                         highlightthickness=1, highlightbackground=th["border"])
        body.pack(fill="both", expand=True, padx=10, pady=(10, 6))
        body.insert("1.0", text)
        body.configure(state="disabled")

        def _close():
            self.help_win = None
            try:
                win.destroy()
            except Exception:
                pass

        win.protocol("WM_DELETE_WINDOW", _close)
        bar = ttk.Frame(win, padding=(10, 0, 10, 10))
        bar.pack(fill="x")
        RoundedButton(bar, text="✕", width=44, height=32, command=_close).pack(side="right")
        win.lift()
        try:
            win.focus_set()
        except Exception:
            pass

    def save_report(self):
        import datetime
        ts = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
        path = os.path.join(os.path.expanduser("~"), "Desktop", f"net-diagnostics-report-{ts}.txt")
        th = theme()
        lines = [t("app_title"), "=" * len(t("app_title")),
                 t("report_date", date=f"{datetime.datetime.now():%Y-%m-%d %H:%M:%S}"),
                 t("report_admin", yes=t("yes_word") if is_admin() else t("no_word")), ""]
        for c in self.last_checks:
            lines.append(f"[{status_text(c.status)}] {c.name} — {c.detail}")
        lines += ["", t("report_log"), self.log_text.get("1.0", "end")]
        try:
            with open(path, "w", encoding="utf-8") as f:
                f.write("\n".join(lines))
            messagebox.showinfo(t("report_title"), t("report_saved", path=path), parent=self.root)
        except Exception as e:
            messagebox.showerror(t("report_title"), t("report_save_fail", err=e), parent=self.root)


def relaunch_as_admin():
    if is_admin():
        return
    args = [a for a in sys.argv[1:] if a not in ("--selftest", "--speedtest")]
    params = subprocess.list2cmdline(args)
    try:
        if getattr(sys, "frozen", False):
            ctypes.windll.shell32.ShellExecuteW(None, "runas", sys.executable, params, None, 1)
        else:
            script = os.path.abspath(__file__)
            ctypes.windll.shell32.ShellExecuteW(None, "runas", sys.executable, subprocess.list2cmdline([script] + args), None, 1)
    except Exception:
        pass


def main():
    if "--selftest" in sys.argv or "--speedtest" in sys.argv:
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
        if "--speedtest" in sys.argv:
            samples = []
            def on_sample(inst, total):
                samples.append(inst)
                print(f"sample: {inst:.1f} Mbit/s (total {total/1e6:.1f} MB)")
            r = download_speed(on_sample=on_sample)
            print(r)
            print(f"samples: {len(samples)}")
            return 0 if r.get("ok") else 1
        checks, info = run_diagnostics(on_progress=print)
        print("\n" + t("total_word"))
        for c in checks:
            print(f"[{status_text(c.status)}] {c.name} — {c.detail}")
        adapters = info.get("adapters", [])
        print("\n" + t("adapter_count", n=len(adapters)))
        for a in adapters:
            print(f" - {a['name']}: IP={a['ips']} gateway={a['gateways']} DNS={a['dns']}")
        return 0
    if tk is None:
        print("Tkinter is not available in this Python build.")
        return 1
    root = tk.Tk()
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(1)  # type: ignore[attr-defined]
    except Exception:
        pass
    App(root)
    root.mainloop()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
