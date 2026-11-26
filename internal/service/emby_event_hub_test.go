package service

import (
	"testing"
	"time"
)

func TestEmbyEventHubPublishesLibraryChanged(t *testing.T) {
	hub := NewEmbyEventHub()
	ch := hub.Subscribe("client-1")
	defer hub.Unsubscribe("client-1")

	hub.PublishMediaUpdated("media-1")

	select {
	case event := <-ch:
		if event["MessageType"] != "LibraryChanged" {
			t.Fatalf("message type = %#v", event["MessageType"])
		}
		data, ok := event["Data"].(map[string]any)
		if !ok {
			t.Fatalf("data = %#v", event["Data"])
		}
		updated, ok := data["ItemsUpdated"].([]string)
		if !ok || len(updated) != 1 || updated[0] != "media-1" {
			t.Fatalf("ItemsUpdated = %#v", data["ItemsUpdated"])
		}
	case <-time.After(time.Second):
		t.Fatal("no LibraryChanged event received")
	}
}
