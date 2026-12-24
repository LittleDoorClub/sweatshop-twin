FROM --platform=$BUILDPLATFORM ubuntu:24.04 AS orca
ARG TARGETARCH
ARG ORCA_VERSION=2.5.4
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl squashfs-tools python3
RUN set -eu; \
    case "$TARGETARCH" in \
      arm64) suffix=aarch64_; sha=e776090e702561546c2efb37f87de89622e966005c461285238417a09b072ec1 ;; \
      amd64) suffix=; sha=aea86c5739040cec064a9e39b60ed3ac2eaa9e8955d2f5a72a2dc021cb91f594 ;; \
      *) exit 1 ;; \
    esac; \
    file="OrcaSlicer_Linux_AppImage_Ubuntu2404_${suffix}V$ORCA_VERSION.AppImage"; \
    curl --fail --location --retry 3 -o /tmp/orca.AppImage "https://github.com/OrcaSlicer/OrcaSlicer/releases/download/v$ORCA_VERSION/$file"; \
    printf '%s  %s\n' "$sha" /tmp/orca.AppImage | sha256sum -c -; \
    offset=$(python3 -c "import struct;h=open('/tmp/orca.AppImage','rb').read(64);o=struct.unpack_from('<Q',h,0x28)[0];s,n=struct.unpack_from('<HH',h,0x3a);print(o+s*n)"); \
    unsquashfs -q -o "$offset" -d /opt/orca /tmp/orca.AppImage

FROM ubuntu:24.04
ENV DEBIAN_FRONTEND=noninteractive LANG=C.UTF-8
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl gpg \
    && install -d -m 0755 /etc/apt/keyrings \
    && curl -fsSL https://packages.mozilla.org/apt/repo-signing-key.gpg -o /etc/apt/keyrings/packages.mozilla.org.asc \
    && gpg --batch --show-keys --with-colons /etc/apt/keyrings/packages.mozilla.org.asc \
      | grep -q '35BAA0B33E9EB396F59CA838C0BA5CE6DC6315A3' \
    && printf '%s\n' 'deb [signed-by=/etc/apt/keyrings/packages.mozilla.org.asc] https://packages.mozilla.org/apt mozilla main' > /etc/apt/sources.list.d/mozilla.list \
    && printf '%s\n' 'Package: *' 'Pin: origin packages.mozilla.org' 'Pin-Priority: 1000' > /etc/apt/preferences.d/mozilla \
    && apt-get update \
    && apt-get install -y --no-install-recommends \
      firefox xvfb openbox x11vnc novnc websockify xauth x11-utils xdotool dbus-x11 gnome-keyring libsecret-tools \
      libgtk-3-0t64 libwebkit2gtk-4.1-0 libgl1 libegl1 libglu1-mesa libopengl0 libgles2 libgl1-mesa-dri \
      libgstreamer1.0-0 libgstreamer-plugins-base1.0-0 gstreamer1.0-plugins-base gstreamer1.0-plugins-good \
      libsecret-1-0 libdbus-1-3 libsm6 libice6 libosmesa6 \
      fonts-dejavu-core media-types xdg-utils desktop-file-utils python3 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd -m -u 10001 -s /bin/bash gabe \
    && install -d -o gabe -g gabe -m 0700 /run/gabe /home/gabe/.config
COPY --from=orca /opt/orca /opt/orca
COPY --chmod=0755 desktop.sh /opt/workspace/desktop.sh
COPY --chmod=0644 server.py /opt/workspace/server.py
RUN /opt/orca/AppRun --help > /dev/null
ENV HOME=/home/gabe DISPLAY=:99 XDG_RUNTIME_DIR=/run/gabe LIBGL_ALWAYS_SOFTWARE=1 PYTHONUNBUFFERED=1 \
    SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt
USER gabe
WORKDIR /home/gabe
EXPOSE 8080 6080
ENTRYPOINT ["python3", "/opt/workspace/server.py"]
