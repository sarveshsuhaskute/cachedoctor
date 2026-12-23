int a[64], b[64];
int main(void) {
    for (int i = 0; i < 64; i++)
        a[i] = 0;
    for (int i = 0; i < 64; i++)
        b[i] = a[i];
    return 0;
}
