/**
 * WebRTC mesh: every participant holds one RTCPeerConnection per other
 * participant. The newcomer creates the offers; existing peers answer.
 * Signaling rides on the Socket.IO connection (see sockets/index.js).
 */
export class Mesh {
  constructor({ socket, iceServers, localStream, onRemoteStream, onPeerGone }) {
    this.socket = socket;
    this.iceServers = iceServers || [];
    this.localStream = localStream;
    this.onRemoteStream = onRemoteStream;
    this.onPeerGone = onPeerGone;
    this.peers = new Map(); // socketId -> { pc, stream, pendingCandidates }
    this.closed = false;

    this._onSignal = this._onSignal.bind(this);
    this._onPeerLeft = this._onPeerLeft.bind(this);
    socket.on('signal', this._onSignal);
    socket.on('room:peer-left', this._onPeerLeft);
  }

  _createPeer(peerId) {
    if (this.peers.has(peerId)) return this.peers.get(peerId);
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const entry = { pc, stream: new MediaStream(), pendingCandidates: [] };
    this.peers.set(peerId, entry);

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.socket.emit('signal', { to: peerId, data: { type: 'candidate', candidate: event.candidate } });
      }
    };

    pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream) {
        entry.stream = stream;
      } else {
        entry.stream.addTrack(event.track);
      }
      this.onRemoteStream?.(peerId, entry.stream);
    };

    pc.onconnectionstatechange = () => {
      if (['failed', 'closed'].includes(pc.connectionState)) {
        this.removePeer(peerId);
      }
    };

    return entry;
  }

  /** Called for every peer that was already in the room when we joined. */
  async offerTo(peerId) {
    const entry = this._createPeer(peerId);
    try {
      const offer = await entry.pc.createOffer();
      await entry.pc.setLocalDescription(offer);
      this.socket.emit('signal', { to: peerId, data: { type: 'offer', sdp: entry.pc.localDescription } });
    } catch (err) {
      console.warn('Could not create an offer for', peerId, err);
    }
  }

  async _onSignal({ from, data }) {
    if (this.closed || !data) return;
    const entry = this._createPeer(from);
    const { pc } = entry;

    try {
      if (data.type === 'offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.socket.emit('signal', { to: from, data: { type: 'answer', sdp: pc.localDescription } });
        for (const candidate of entry.pendingCandidates.splice(0)) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        }
      } else if (data.type === 'answer') {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
        }
        for (const candidate of entry.pendingCandidates.splice(0)) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        }
      } else if (data.type === 'candidate' && data.candidate) {
        if (pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
        } else {
          entry.pendingCandidates.push(data.candidate);
        }
      }
    } catch (err) {
      console.warn('Signaling error from', from, err);
    }
  }

  _onPeerLeft({ socketId }) {
    this.removePeer(socketId);
  }

  removePeer(peerId) {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    try {
      entry.pc.onicecandidate = null;
      entry.pc.ontrack = null;
      entry.pc.close();
    } catch {
      /* already closed */
    }
    this.peers.delete(peerId);
    this.onPeerGone?.(peerId);
  }

  /** Replace the outgoing video track on every connection (camera on/off). */
  async replaceVideoTrack(track) {
    for (const { pc } of this.peers.values()) {
      const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
      if (sender) await sender.replaceTrack(track);
    }
  }

  destroy() {
    this.closed = true;
    this.socket.off('signal', this._onSignal);
    this.socket.off('room:peer-left', this._onPeerLeft);
    for (const peerId of [...this.peers.keys()]) this.removePeer(peerId);
  }
}
