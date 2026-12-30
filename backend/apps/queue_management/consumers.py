import json
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer


@database_sync_to_async
def _get_public_queue_snapshot(salon_id: int):
    from apps.queue_management.services import build_queue_snapshot
    from apps.salons.models import Salon

    salon = Salon.objects.filter(pk=salon_id, is_active=True).first()
    if salon is None:
        return None
    return build_queue_snapshot(salon, include_private=False)


class SalonQueueConsumer(AsyncWebsocketConsumer):
    """
    Public-safe WebSocket consumer at ws/queue/{salon_id}/.
    Joins channel group `salon_queue_{salon_id}` and streams sanitized queue snapshots
    with ZERO customer PII (no names, phone numbers, or emails).
    """

    async def connect(self):
        raw_id = self.scope["url_route"]["kwargs"].get("salon_id")
        if not raw_id or not str(raw_id).isdigit():
            await self.close(code=4400)
            return

        self.salon_id = int(raw_id)
        self.group_name = f"salon_queue_{self.salon_id}"

        snapshot = await _get_public_queue_snapshot(self.salon_id)
        if snapshot is None:
            await self.close(code=4404)
            return

        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        await self.send(text_data=json.dumps({"type": "queue.snapshot", "data": snapshot}))

    async def disconnect(self, close_code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def receive(self, text_data=None, bytes_data=None):
        if text_data:
            try:
                msg = json.loads(text_data)
            except ValueError:
                return
            if msg.get("action") == "ping":
                await self.send(text_data=json.dumps({"type": "pong"}))
            elif msg.get("action") == "refresh":
                snapshot = await _get_public_queue_snapshot(self.salon_id)
                if snapshot is not None:
                    await self.send(
                        text_data=json.dumps({"type": "queue.snapshot", "data": snapshot})
                    )

    async def queue_update(self, event):
        await self.send(
            text_data=json.dumps({"type": "queue.update", "data": event["payload"]})
        )
