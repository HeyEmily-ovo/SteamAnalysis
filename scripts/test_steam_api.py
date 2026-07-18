"""
Steam Web API 连通性测试脚本
用法：
    python test_steam_api.py
    python test_steam_api.py --key YOUR_API_KEY --id STEAMID64
    python test_steam_api.py --proxy http://127.0.0.1:7890
    python test_steam_api.py --key YOUR_KEY --id STEAMID --proxy http://127.0.0.1:7890
"""

import argparse
import sys
import time
from urllib.parse import urlencode
from urllib.request import urlopen, Request, ProxyHandler, build_opener, install_opener
from urllib.error import URLError, HTTPError
import json
import ssl

# ===== 获取用户输入 =====
def prompt_input(prompt_text: str, env_var: str = None) -> str:
    """优先从环境变量读取，否则交互式输入"""
    import os
    if env_var and os.environ.get(env_var):
        val = os.environ[env_var]
        print(f"  ✓ 从环境变量 {env_var} 读取")
        return val
    return input(prompt_text).strip()


# ===== API 调用 =====
def steam_api_call(endpoint: str, params: dict, timeout: int = 30) -> dict:
    """调用 Steam Web API，返回解析后的 JSON"""
    url = f"https://api.steampowered.com/{endpoint}/?{urlencode(params)}"
    print(f"  → {url[:90]}...")

    req = Request(url, headers={
        "User-Agent": "SteamAnalysis/1.0 (Python Test Script)",
        "Accept": "application/json"
    })

    try:
        with urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            print(f"  ← HTTP {resp.status}")
            return data
    except HTTPError as e:
        body = e.read().decode("utf-8", errors="replace")
        print(f"  ✗ HTTP {e.code}: {body[:200]}")
        raise
    except URLError as e:
        print(f"  ✗ 网络错误: {e.reason}")
        raise
    except Exception as e:
        print(f"  ✗ 异常: {type(e).__name__}: {e}")
        raise


# ===== 设置代理 =====
def setup_proxy(proxy_url: str = None):
    """配置 HTTP/HTTPS 代理"""
    if proxy_url:
        proxy_handler = ProxyHandler({
            "http": proxy_url,
            "https": proxy_url
        })
        opener = build_opener(proxy_handler)
        install_opener(opener)
        print(f"🔌 代理已设置: {proxy_url}\n")


# ===== SSL 宽松模式（国内可能需要） =====
def setup_ssl_lax():
    """创建不验证证书的 SSL 上下文 — 仅用于测试"""
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    return ctx


# ===== 主流程 =====
def main():
    parser = argparse.ArgumentParser(description="Steam Web API 连通性测试")
    parser.add_argument("--key", help="Steam Web API Key")
    parser.add_argument("--id", help="SteamID64 或自定义 URL")
    parser.add_argument("--proxy", help="代理地址，如 http://127.0.0.1:7890")
    parser.add_argument("--no-ssl-verify", action="store_true", help="跳过 SSL 证书验证（国内网络可能需开启）")
    args = parser.parse_args()

    print("=" * 60)
    print("  Steam Web API 连通性测试")
    print("=" * 60)
    print()

    # ---------- 1. 配置 ----------
    if args.no_ssl_verify:
        ssl_context = setup_ssl_lax()
        ssl._create_default_https_context = lambda: ssl_context
        print("⚠️  SSL 验证已关闭（--no-ssl-verify）\n")

    if args.proxy:
        setup_proxy(args.proxy)

    api_key = args.key or prompt_input("请输入 Steam Web API Key: ", "STEAM_API_KEY")
    if not api_key:
        print("❌ 必须提供 API Key")
        return 1

    steam_input = args.id or prompt_input("请输入 SteamID64 或自定义 URL: ", "STEAM_STEAM_ID")
    if not steam_input:
        print("❌ 必须提供 SteamID")
        return 1

    print()

    # ---------- 2. 网络连通性预检 ----------
    print("📡 [1/4] 测试网络连通性...")
    try:
        test_req = Request("https://api.steampowered.com/ISteamWebAPIUtil/GetServerInfo/v1/")
        with urlopen(test_req, timeout=15) as resp:
            print(f"  ✓ Steam API 服务器可达 (HTTP {resp.status})")
    except Exception as e:
        print(f"  ✗ 无法连接 Steam API: {e}")
        print()
        print("  🔧 建议：")
        print("     1. 确认网络正常，能访问 api.steampowered.com")
        print("     2. 尝试 --proxy http://127.0.0.1:7890")
        print("     3. 尝试 --no-ssl-verify")
    print()

    # ---------- 3. 解析 SteamID ----------
    steam_id64 = steam_input
    if not steam_input.isdigit() or len(steam_input) != 17:
        print(f"🔍 [2/4] 解析自定义 URL: {steam_input}")
        try:
            data = steam_api_call(
                "ISteamUser/ResolveVanityURL/v1",
                {"key": api_key, "vanityurl": steam_input}
            )
            resp = data.get("response", {})
            if resp.get("success") == 1:
                steam_id64 = resp["steamid"]
                print(f"  ✓ 解析成功: {steam_id64}")
            else:
                print(f"  ✗ 无法解析: {resp.get('message', '未知错误')}")
                return 1
        except Exception:
            return 1
    else:
        print(f"🔍 [2/4] SteamID64: {steam_id64}")

    print()

    # ---------- 4. 获取玩家信息 ----------
    print("👤 [3/4] 获取玩家基本信息...")
    try:
        data = steam_api_call(
            "ISteamUser/GetPlayerSummaries/v2",
            {"key": api_key, "steamids": steam_id64}
        )
        players = data.get("response", {}).get("players", [])
        if players:
            p = players[0]
            print(f"  ✓ 玩家名: {p.get('personaname', '未知')}")
            print(f"    头像: {p.get('avatarfull', '无')[:60]}...")
            print(f"    资料页: {p.get('profileurl', '无')}")
            print(f"    在线状态: {p.get('personastate', '?')}")
            if p.get("timecreated"):
                created = time.strftime("%Y-%m-%d", time.gmtime(p["timecreated"]))
                print(f"    注册时间: {created}")
        else:
            print("  ✗ 未获取到玩家数据（API Key 可能无效）")
    except Exception:
        print("  ⚠️  获取玩家信息失败，继续尝试获取游戏...")

    print()

    # ---------- 5. 获取游戏列表 ----------
    print("🎮 [4/4] 获取游戏库...")
    try:
        t0 = time.time()
        data = steam_api_call(
            "IPlayerService/GetOwnedGames/v1",
            {
                "key": api_key,
                "steamid": steam_id64,
                "include_appinfo": "1",
                "include_played_free_games": "1"
            }
        )
        elapsed = time.time() - t0

        resp = data.get("response", {})
        game_count = resp.get("game_count", 0)
        games = resp.get("games", [])

        print(f"  ✓ 共 {game_count} 款游戏 (耗时 {elapsed:.1f}s)")

        if games:
            # 显示 Top 10
            sorted_games = sorted(games, key=lambda g: g.get("playtime_forever", 0), reverse=True)
            print()
            print(f"  📊 游玩时长 Top 10:")
            print(f"  {'排名':<5} {'游戏名':<40} {'总时长':>8}")
            print(f"  {'-'*55}")
            for i, g in enumerate(sorted_games[:10], 1):
                name = g.get("name", "未知")
                minutes = g.get("playtime_forever", 0)
                hours = minutes / 60
                # 截断长名字
                display_name = name[:38] + ".." if len(name) > 40 else name
                print(f"  {i:<5} {display_name:<40} {hours:>7.1f}h")
        else:
            print()
            print("  ⚠️  游戏列表为空！")
            print("     → 请检查: Steam 个人资料 → 隐私设置 → 游戏详情 → 设为\"公开\"")
    except Exception:
        print("  ✗ 获取游戏列表失败")
        return 1

    print()
    print("=" * 60)
    print("  ✅ 测试完成！")
    print("=" * 60)
    return 0


if __name__ == "__main__":
    sys.exit(main())
