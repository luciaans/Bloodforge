#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>

static BOOL CALLBACK set_icon(HWND window, LPARAM unused) {
    WCHAR name[64];
    if (!GetClassNameW(window, name, 64) || lstrcmpW(name, L"BloodUiWindowClass"))
        return TRUE;

    for (int small = 0; small <= 1; ++small) {
        HICON icon = LoadImageW(GetModuleHandleW(NULL), MAKEINTRESOURCEW(1),
            IMAGE_ICON, GetSystemMetrics(small ? SM_CXSMICON : SM_CXICON),
            GetSystemMetrics(small ? SM_CYSMICON : SM_CYICON), LR_SHARED);
        if (icon)
            SendMessageW(window, WM_SETICON, small ? ICON_SMALL : ICON_BIG, (LPARAM)icon);
    }
    return FALSE;
}
#endif

void bloodforge_set_icon(void) {
#ifdef _WIN32
    EnumThreadWindows(GetCurrentThreadId(), set_icon, 0);
#endif
}
